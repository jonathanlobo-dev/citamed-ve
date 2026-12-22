/**
 * subscriptionService.js - CitaMed
 * Suscripción del médico: prueba de 15 días, pagos reportados y su revisión por el admin.
 * Con SUBSCRIPTIONS_ENABLED apagado no consulta ninguna tabla nueva (todo el mundo queda como cuenta anterior).
 */
const db = require('../models');
const sub = require('../utils/subscriptionState');
const platformSettings = require('./platformSettingsService');
const planReceipt = require('./planReceiptService');

const PAYMENT_INFO_KEY = 'subscription_payment_info';
const PAYMENT_INFO_FIELDS = ['pagoMovil', 'transferencia', 'zelle', 'notes'];
const PAYMENT_INFO_MAX = 600;

const fail = (statusCode, code, message) => Object.assign(new Error(message), { statusCode, code });
const enabled = () => sub.isSubscriptionsEnabled();
const dateEs = (d) => new Date(d).toLocaleDateString('es-VE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Caracas' });
const planName = (id) => ({ basico: 'Básico', pro: 'Pro' }[id] || id);

async function notifyQuiet(userId, n) {
  try { await require('./notificationService').notify(userId, n); } catch { /* un aviso no frena el flujo */ }
}

async function hasPending(userId, transaction) {
  return (await db.SubscriptionPayment.count({ where: { userId, status: 'pending' }, transaction })) > 0;
}

/** Estado calculado de un médico. Apagado o sin fila: legacy. */
async function getState(userId, now = new Date()) {
  if (!enabled() || !userId) return { ...sub.computeSubscriptionState(null, { now }), subscription: null };
  const row = await db.DoctorSubscription.findOne({ where: { userId } });
  if (!row) return { ...sub.computeSubscriptionState(null, { now }), subscription: null };
  const pending = await hasPending(userId);
  return { ...sub.computeSubscriptionState(row, { now, hasPendingPayment: pending }), subscription: row };
}

/** Plan que rige los límites (null = el del perfil, sin cambios). Nunca lanza. */
async function planOverrideFor(userId) {
  if (!enabled()) return null;
  try { return (await getState(userId)).planId; } catch { return null; }
}

/**
 * Para los listados públicos: de estos médicos, cuáles no reciben citas nuevas (misma regla que
 * assertCanReceiveAppointments, en dos consultas para toda la lista). Si falla, no oculta a nadie.
 */
async function getBlockedUserIds(userIds = [], now = new Date()) {
  const ids = userIds.map(Number).filter(Number.isInteger);
  if (!enabled() || !ids.length) return new Set();
  try {
    const [rows, pending] = await Promise.all([
      db.DoctorSubscription.findAll({ where: { userId: ids } }),
      db.SubscriptionPayment.findAll({ where: { userId: ids, status: 'pending' }, attributes: ['userId'], raw: true })
    ]);
    return sub.blockedUserIds(rows, pending.map((p) => p.userId), now);
  } catch (error) {
    console.error('[subscription] No se pudo revisar el listado:', error.message);
    return new Set();
  }
}

/**
 * La prueba empieza cuando el admin aprueba la verificación. Idempotente: volver a aprobar no la reinicia.
 * Un médico que ya estaba aprobado antes (cuenta anterior) conserva su acceso completo: no recibe prueba.
 * Un fallo aquí nunca rompe la aprobación.
 */
async function startTrialIfNeeded(userId, { wasApprovedBefore = false, now = new Date() } = {}) {
  if (!enabled() || !userId || wasApprovedBefore) return null;
  try {
    const existing = await db.DoctorSubscription.findOne({ where: { userId } });
    if (existing) return existing;
    const row = await db.DoctorSubscription.create({ userId, ...sub.trialDates(now) });
    await notifyQuiet(userId, {
      type: 'subscription',
      title: 'Tu prueba de 15 días empezó',
      body: 'Tienes todo el plan Pro sin pagar nada. Puedes ver tu plan cuando quieras.',
      url: '/medico/plan',
      tag: 'subscription'
    });
    return row;
  } catch (error) {
    if (error && error.name === 'SequelizeUniqueConstraintError') return db.DoctorSubscription.findOne({ where: { userId } });
    console.error('[subscription] No se pudo iniciar la prueba:', error.message);
    return null;
  }
}

/** Frena la creación de citas nuevas de un médico con la suscripción vencida. */
async function assertCanReceiveAppointments(doctorUserId, audience = 'patient') {
  if (!enabled() || !doctorUserId) return;
  const state = await getState(doctorUserId);
  if (state.canReceiveAppointments) return;
  throw fail(403, 'SUBSCRIPTION_EXPIRED', audience === 'staff' ? sub.EXPIRED_STAFF_MESSAGE : sub.EXPIRED_PATIENT_MESSAGE);
}

const serializePayment = (p) => ({
  id: p.id,
  planId: p.planId,
  planName: planName(p.planId),
  billingCycle: p.billingCycle,
  method: p.method,
  reference: p.reference,
  paidAt: p.paidAt,
  expectedAmountUsd: Number(p.expectedAmountUsd),
  reportedAmount: Number(p.reportedAmount),
  reportedCurrency: p.reportedCurrency,
  exchangeRate: p.exchangeRate ? Number(p.exchangeRate) : null,
  status: p.status,
  rejectReason: p.rejectReason || null,
  periodStart: p.periodStart,
  periodEnd: p.periodEnd,
  reviewedAt: p.reviewedAt,
  receiptNumber: p.receiptNumber || null,
  createdAt: p.createdAt
});

function serializeStatus(state) {
  return {
    enabled: true,
    state: state.state,
    daysLeft: state.daysLeft,
    endsAt: state.endsAt,
    canReceiveAppointments: state.canReceiveAppointments,
    planId: state.planId,
    paidPlanId: state.subscription?.planId || null,
    billingCycle: state.subscription?.billingCycle || null,
    trialEndsAt: state.subscription?.trialEndsAt || null,
    currentPeriodEnd: state.subscription?.currentPeriodEnd || null
  };
}

/** Lo que ve el médico en Mi plan. Apagado: { enabled: false }. */
async function getDoctorOverview(userId) {
  if (!enabled()) return { enabled: false };
  const state = await getState(userId);
  const payments = state.subscription
    ? await db.SubscriptionPayment.findAll({ where: { userId }, order: [['createdAt', 'DESC']], limit: 30 })
    : [];
  return {
    ...serializeStatus(state),
    pendingPayment: payments.find((p) => p.status === 'pending') ? serializePayment(payments.find((p) => p.status === 'pending')) : null,
    payments: payments.map(serializePayment),
    paymentInfo: await getPaymentInfo()
  };
}

async function reportPayment(userId, body, now = new Date()) {
  if (!enabled()) throw fail(404, 'SUBSCRIPTIONS_DISABLED', 'No disponible');
  const row = await db.DoctorSubscription.findOne({ where: { userId } });
  if (!row) throw fail(400, 'NO_SUBSCRIPTION', 'Tu cuenta tiene acceso completo; no necesitas pagar nada por ahora.');
  const { errors, values } = sub.validatePaymentReport(body, now);
  if (errors.length) throw fail(400, 'VALIDATION', errors[0]);
  const plan = await db.Plan.findOne({ where: { id: values.planId, active: true } });
  const expected = sub.expectedAmountUsd(plan, values.billingCycle);
  if (expected === null) throw fail(400, 'PLAN_NOT_AVAILABLE', 'Ese plan no está disponible.');
  if (await hasPending(userId)) throw fail(409, 'PAYMENT_PENDING', 'Ya tienes un pago en revisión. Espera a que lo revisemos.');

  // Tasa BCV del momento, para que el admin compare los bolívares reportados (sin tasa, el reporte sigue)
  let exchangeRate = null;
  if (values.reportedCurrency === 'VES') {
    try { exchangeRate = (await require('./exchangeRateService').getCurrent('USD/VES'))?.rate || null; } catch { /* sin tasa */ }
  }

  try {
    const payment = await db.sequelize.transaction(async (transaction) => {
      const locked = await db.DoctorSubscription.findOne({ where: { userId }, lock: transaction.LOCK.UPDATE, transaction });
      const created = await db.SubscriptionPayment.create({ userId, ...values, expectedAmountUsd: expected, exchangeRate }, { transaction });
      // Una sola gracia por vencimiento: solo se concede si todavía no se dio para este
      const grace = sub.graceOnReport(locked, now);
      if (grace) await locked.update(grace, { transaction });
      return created;
    });
    return serializePayment(payment);
  } catch (error) {
    if (error && error.name === 'SequelizeUniqueConstraintError') throw fail(409, 'PAYMENT_PENDING', 'Ya tienes un pago en revisión. Espera a que lo revisemos.');
    throw error;
  }
}

// ---- Admin ----

async function listPayments({ status = 'pending', limit = 100 } = {}) {
  if (!enabled()) return [];
  const where = ['pending', 'approved', 'rejected'].includes(status) ? { status } : {};
  const rows = await db.SubscriptionPayment.findAll({ where, order: [['createdAt', status === 'pending' ? 'ASC' : 'DESC']], limit: Math.min(Number(limit) || 100, 200) });
  const users = await db.User.findAll({ where: { id: [...new Set(rows.map((r) => r.userId))] }, attributes: ['id', 'firstName', 'lastName', 'email'] });
  const byId = new Map(users.map((u) => [u.id, u]));
  return rows.map((r) => {
    const u = byId.get(r.userId);
    return { ...serializePayment(r), doctorId: r.userId, doctorName: u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() : '', doctorEmail: u?.email || '' };
  });
}

async function approvePayment(paymentId, adminId, now = new Date()) {
  if (!enabled()) throw fail(404, 'SUBSCRIPTIONS_DISABLED', 'No disponible');
  const result = await db.sequelize.transaction(async (transaction) => {
    const payment = await db.SubscriptionPayment.findByPk(paymentId, { lock: transaction.LOCK.UPDATE, transaction });
    if (!payment) throw fail(404, 'NOT_FOUND', 'Pago no encontrado');
    if (payment.status !== 'pending') throw fail(409, 'ALREADY_REVIEWED', 'Este pago ya fue revisado.');
    const row = await db.DoctorSubscription.findOne({ where: { userId: payment.userId }, lock: transaction.LOCK.UPDATE, transaction });
    if (!row) throw fail(409, 'NO_SUBSCRIPTION', 'El médico no tiene suscripción.');
    const period = sub.computePeriod(row, payment.billingCycle, now);
    await row.update({
      previousPlanId: sub.previousPlanFor(row, payment.planId, now),
      planId: payment.planId,
      billingCycle: payment.billingCycle,
      currentPeriodStart: period.periodStart,
      currentPeriodEnd: period.periodEnd
    }, { transaction });
    const receipt = await planReceipt.issueFields(payment.userId, now, transaction);
    await payment.update({ ...receipt, status: 'approved', reviewedBy: adminId, reviewedAt: now, periodStart: period.periodStart, periodEnd: period.periodEnd }, { transaction });
    return { payment, period };
  });
  await notifyQuiet(result.payment.userId, {
    type: 'subscription',
    title: 'Pago aprobado',
    body: `Tu plan ${planName(result.payment.planId)} está activo hasta el ${dateEs(result.period.periodEnd)}. Ya puedes descargar tu recibo.`,
    url: '/medico/plan',
    tag: 'subscription'
  });
  // El pago ya quedó aprobado: si el correo falla, el admin lo reenvía
  const { sent } = await planReceipt.sendReceiptEmail(result.payment.id).catch(() => ({ sent: false }));
  return { ...serializePayment(result.payment), receiptEmailed: sent };
}

async function rejectPayment(paymentId, adminId, reason, now = new Date()) {
  if (!enabled()) throw fail(404, 'SUBSCRIPTIONS_DISABLED', 'No disponible');
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (text.length < 3 || text.length > 300) throw fail(400, 'VALIDATION', 'Escribe el motivo del rechazo (entre 3 y 300 caracteres).');
  const payment = await db.sequelize.transaction(async (transaction) => {
    const p = await db.SubscriptionPayment.findByPk(paymentId, { lock: transaction.LOCK.UPDATE, transaction });
    if (!p) throw fail(404, 'NOT_FOUND', 'Pago no encontrado');
    if (p.status !== 'pending') throw fail(409, 'ALREADY_REVIEWED', 'Este pago ya fue revisado.');
    await p.update({ status: 'rejected', reviewedBy: adminId, reviewedAt: now, rejectReason: text }, { transaction });
    return p;
  });
  await notifyQuiet(payment.userId, {
    type: 'subscription',
    title: 'No pudimos confirmar tu pago',
    body: `Motivo: ${text}. Puedes reportarlo de nuevo en Mi plan.`,
    url: '/medico/plan',
    tag: 'subscription'
  });
  return serializePayment(payment);
}

async function getDoctorSubscriptionForAdmin(userId) {
  if (!enabled()) return { enabled: false };
  const state = await getState(userId);
  return { ...serializeStatus(state), hasSubscription: !!state.subscription };
}

// ---- Datos de pago de CitaMed (platform_settings; vacíos por defecto) ----

async function getPaymentInfo() {
  const raw = await platformSettings.get(PAYMENT_INFO_KEY, {});
  const out = {};
  for (const k of PAYMENT_INFO_FIELDS) out[k] = typeof raw?.[k] === 'string' ? raw[k] : '';
  return out;
}

async function setPaymentInfo(body = {}, adminId) {
  const value = {};
  for (const k of PAYMENT_INFO_FIELDS) {
    if (body[k] === undefined || body[k] === null) { value[k] = ''; continue; }
    if (typeof body[k] !== 'string' || body[k].length > PAYMENT_INFO_MAX) throw fail(400, 'VALIDATION', `El texto de ${k} es demasiado largo (máximo ${PAYMENT_INFO_MAX} caracteres).`);
    value[k] = body[k].trim();
  }
  await platformSettings.set(PAYMENT_INFO_KEY, value, adminId);
  return value;
}

// ---- Avisos de vencimiento (job diario) ----

async function sendExpiryReminders(now = new Date()) {
  if (!enabled()) return { sent: 0 };
  let sent = 0;
  const rows = await db.DoctorSubscription.findAll();
  for (const row of rows) {
    try {
      const st = sub.computeSubscriptionState(row, { now, hasPendingPayment: await hasPending(row.userId) });
      if (st.state === 'legacy' || st.state === 'in_review') continue;
      const expired = st.state === 'expired';
      if (expired && now.getTime() - new Date(st.endsAt).getTime() > 7 * sub.DAY_MS) continue;
      const stage = sub.reminderStage(st.daysLeft, expired);
      if (!sub.shouldSendReminder(row.lastReminder, st.endsAt, stage)) continue;
      const isTrial = st.state === 'trial';
      const what = isTrial ? 'tu prueba gratis' : `tu plan ${planName(st.planId)}`;
      const n = stage === 0
        ? {
          title: isTrial || !row.currentPeriodEnd ? 'Tu prueba terminó' : 'Tu plan venció',
          body: 'Conservas tus pacientes e historias. Elige un plan para volver a recibir citas.'
        }
        : {
          title: stage === 1 ? `Queda 1 día de ${what}` : `A ${what} le quedan ${st.daysLeft} días`,
          body: 'Elige tu plan en Mi plan para no dejar de recibir citas.'
        };
      await notifyQuiet(row.userId, { type: 'subscription', url: '/medico/plan', tag: 'subscription', ...n });
      await row.update({ lastReminder: sub.reminderMarker(st.endsAt, stage) });
      sent += 1;
    } catch (error) {
      console.error('[subscription] Aviso fallido:', error.message);
    }
  }
  return { sent };
}

module.exports = {
  getState, getBlockedUserIds, planOverrideFor, startTrialIfNeeded, assertCanReceiveAppointments, getDoctorOverview, reportPayment,
  listPayments, approvePayment, rejectPayment, getDoctorSubscriptionForAdmin, getPaymentInfo, setPaymentInfo,
  sendExpiryReminders, PAYMENT_INFO_KEY
};
