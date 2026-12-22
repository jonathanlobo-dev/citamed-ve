/**
 * subscriptionState.js - CitaMed
 * Estado de la suscripción del médico. Funciones puras (sin base de datos, con `now` inyectable).
 * Todo depende del interruptor SUBSCRIPTIONS_ENABLED: apagado, nadie cambia y no se consulta nada.
 *
 * Estados: legacy (sin fila: acceso completo), trial, active, in_review (pago reportado pendiente
 * y ya venció: gracia única), expired (no recibe citas nuevas; todo lo demás sigue igual).
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const TRIAL_DAYS = 15;
const GRACE_DAYS = 5;
const TRIAL_PLAN_ID = 'pro';
const EXPIRED_PLAN_ID = 'basico';
const REMINDER_STAGES = [5, 3, 1, 0];
const CYCLES = { monthly: 1, annual: 12 };
const METHODS = ['pago_movil', 'transferencia', 'zelle'];
const PAYABLE_PLANS = ['basico', 'pro'];

const EXPIRED_PATIENT_MESSAGE = 'Este médico no está recibiendo citas nuevas por ahora.';
const EXPIRED_STAFF_MESSAGE = 'La suscripción del consultorio venció, por eso no se pueden crear citas nuevas. Elige un plan en Mi plan para volver a recibirlas.';

function isSubscriptionsEnabled(env = process.env) {
  return String(env.SUBSCRIPTIONS_ENABLED || '').toLowerCase() === 'true';
}

const toDate = (v) => (v ? new Date(v) : null);
const ms = (v) => (v ? new Date(v).getTime() : null);

/** Suma meses calendario en UTC sin desbordar (31 ene + 1 mes = 28/29 feb). */
function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY_MS);

/** Fin del acceso ya pagado o de prueba: el mayor entre la prueba y el período pagado. */
function accessEnd(sub) {
  const ends = [ms(sub.trialEndsAt), ms(sub.currentPeriodEnd)].filter((x) => x !== null);
  return ends.length ? new Date(Math.max(...ends)) : null;
}

/** Fin de la gracia única de un vencimiento, o null si no hay gracia vigente para ese vencimiento. */
function graceEndsAt(sub) {
  const end = accessEnd(sub);
  if (!end || !sub.graceStartedAt || ms(sub.graceForEnd) !== end.getTime()) return null;
  return addDays(new Date(Math.max(ms(sub.graceStartedAt), end.getTime())), GRACE_DAYS);
}

/**
 * @param {object|null} sub fila de doctor_subscriptions (o null)
 * @param {{ now?: Date, hasPendingPayment?: boolean }} opts
 * @returns {{ state: string, daysLeft: number|null, endsAt: Date|null, canReceiveAppointments: boolean, planId: string|null }}
 */
function computeSubscriptionState(sub, { now = new Date(), hasPendingPayment = false } = {}) {
  if (!sub) return { state: 'legacy', daysLeft: null, endsAt: null, canReceiveAppointments: true, planId: null };
  const t = now.getTime();
  const trialEnd = toDate(sub.trialEndsAt);
  const periodEnd = toDate(sub.currentPeriodEnd);
  const daysTo = (d) => Math.max(0, Math.ceil((d.getTime() - t) / DAY_MS));

  if (trialEnd && t < trialEnd.getTime()) {
    return { state: 'trial', daysLeft: daysTo(trialEnd), endsAt: trialEnd, canReceiveAppointments: true, planId: TRIAL_PLAN_ID };
  }
  if (periodEnd && t < periodEnd.getTime()) {
    // Renovó con un plan menor antes de vencer: hasta que empiece el período nuevo conserva el anterior
    const keepsPrevious = sub.previousPlanId && sub.currentPeriodStart && t < ms(sub.currentPeriodStart);
    return { state: 'active', daysLeft: daysTo(periodEnd), endsAt: periodEnd, canReceiveAppointments: true, planId: (keepsPrevious ? sub.previousPlanId : sub.planId) || TRIAL_PLAN_ID };
  }
  const end = accessEnd(sub);
  const grace = graceEndsAt(sub);
  if (hasPendingPayment && grace && t < grace.getTime()) {
    return { state: 'in_review', daysLeft: daysTo(grace), endsAt: grace, canReceiveAppointments: true, planId: sub.planId || TRIAL_PLAN_ID };
  }
  return { state: 'expired', daysLeft: 0, endsAt: end, canReceiveAppointments: false, planId: EXPIRED_PLAN_ID };
}

/** Ids (userId) que hoy no reciben citas nuevas. Sin fila de suscripción nunca se bloquea. */
function blockedUserIds(rows = [], pendingUserIds = [], now = new Date()) {
  const pending = new Set(pendingUserIds.map(Number));
  return new Set(rows
    .filter((row) => !computeSubscriptionState(row, { now, hasPendingPayment: pending.has(Number(row.userId)) }).canReceiveAppointments)
    .map((row) => Number(row.userId)));
}

/** Plan que se conserva hasta que empiece el período nuevo: solo al bajar de Pro con días Pro ya pagados. */
function previousPlanFor(sub, newPlanId, now = new Date()) {
  const current = computeSubscriptionState(sub, { now });
  return current.state === 'active' && current.planId === TRIAL_PLAN_ID && newPlanId !== TRIAL_PLAN_ID ? TRIAL_PLAN_ID : null;
}

/** Datos de la prueba que empieza `now`. */
function trialDates(now = new Date()) {
  return { trialStartedAt: now, trialEndsAt: addDays(now, TRIAL_DAYS) };
}

/**
 * Período que crea un pago aprobado: empieza al terminar la prueba o el período vigente (no se pierden
 * días) o, si ya venció, hoy. Dura 1 o 12 meses.
 */
function computePeriod(sub, cycle, now = new Date()) {
  const months = CYCLES[cycle];
  if (!months) throw new Error('Ciclo de pago no válido');
  const end = accessEnd(sub);
  const start = end && end.getTime() > now.getTime() ? end : now;
  return { periodStart: start, periodEnd: addMonths(start, months) };
}

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Monto que debe pagar el médico, calculado desde la fila de plans (el cliente nunca lo manda). */
function expectedAmountUsd(plan, cycle) {
  if (!plan || !CYCLES[cycle]) return null;
  const price = Number(plan.priceMonthlyUsd);
  if (!Number.isFinite(price)) return null;
  if (cycle === 'monthly') return round2(price);
  const months = Number.isInteger(Number(plan.annualMonths)) ? Number(plan.annualMonths) : 10;
  return round2(price * months);
}

/**
 * Datos de gracia que se guardan al reportar un pago. Solo se concede una gracia por vencimiento:
 * si ya se concedió para este mismo vencimiento, no cambia (reportes repetidos o rechazados no la extienden).
 * @returns {{ graceStartedAt: Date, graceForEnd: Date }|null} null = no hay nada que cambiar
 */
function graceOnReport(sub, now = new Date()) {
  const end = accessEnd(sub);
  if (!end) return null;
  if (ms(sub.graceForEnd) === end.getTime()) return null;
  return { graceStartedAt: now, graceForEnd: end };
}

/** Etapa del aviso de vencimiento (5, 3, 1 o 0 al vencer), o null si todavía falta mucho. */
function reminderStage(daysLeft, expired = false) {
  if (expired) return 0;
  if (daysLeft === null || daysLeft === undefined || daysLeft > 5) return null;
  if (daysLeft <= 1) return 1;
  if (daysLeft <= 3) return 3;
  return 5;
}

/** Marca guardada de un aviso: vencimiento + etapa. Solo se envía si la etapa es nueva y más cercana. */
function reminderMarker(endsAt, stage) {
  return `${new Date(endsAt).getTime()}:${stage}`;
}

function shouldSendReminder(lastMarker, endsAt, stage) {
  if (stage === null || stage === undefined || !endsAt) return false;
  if (!lastMarker) return true;
  const [lastEnd, lastStage] = String(lastMarker).split(':').map(Number);
  if (lastEnd !== new Date(endsAt).getTime()) return true;
  return REMINDER_STAGES.indexOf(stage) > REMINDER_STAGES.indexOf(lastStage);
}

/** Valida el reporte de pago del médico. El monto esperado NO viene aquí: lo pone el servidor. */
function validatePaymentReport(body = {}, now = new Date()) {
  const errors = [];
  const planId = typeof body.planId === 'string' ? body.planId.trim() : '';
  if (!PAYABLE_PLANS.includes(planId)) errors.push('Elige el plan que pagaste.');
  const cycle = typeof body.billingCycle === 'string' ? body.billingCycle : '';
  if (!CYCLES[cycle]) errors.push('Elige si pagaste el mes o el año.');
  const method = typeof body.method === 'string' ? body.method : '';
  if (!METHODS.includes(method)) errors.push('Elige el método de pago.');
  const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
  if (reference.length < 3 || reference.length > 80) errors.push('Escribe la referencia del pago (entre 3 y 80 caracteres).');
  const paidAt = typeof body.paidAt === 'string' ? body.paidAt.trim() : '';
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(paidAt) && !Number.isNaN(Date.parse(`${paidAt}T00:00:00Z`));
  if (!dateOk) errors.push('Escribe la fecha del pago.');
  else if (Date.parse(`${paidAt}T00:00:00Z`) > now.getTime() + DAY_MS) errors.push('La fecha del pago no puede ser futura.');
  else if (Date.parse(`${paidAt}T00:00:00Z`) < now.getTime() - 120 * DAY_MS) errors.push('La fecha del pago es demasiado antigua.');
  const currency = method === 'zelle' ? 'USD' : 'VES'; // pago móvil y transferencia siempre son en bolívares
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) errors.push('Escribe el monto que pagaste.');
  return {
    errors,
    values: errors.length ? null : { planId, billingCycle: cycle, method, reference, paidAt, reportedCurrency: currency, reportedAmount: round2(amount) }
  };
}

module.exports = {
  DAY_MS, TRIAL_DAYS, GRACE_DAYS, TRIAL_PLAN_ID, EXPIRED_PLAN_ID, CYCLES, METHODS, PAYABLE_PLANS,
  EXPIRED_PATIENT_MESSAGE, EXPIRED_STAFF_MESSAGE,
  isSubscriptionsEnabled, addMonths, addDays, accessEnd, graceEndsAt, computeSubscriptionState, blockedUserIds, previousPlanFor, trialDates,
  computePeriod, expectedAmountUsd, graceOnReport, reminderStage, reminderMarker, shouldSendReminder,
  validatePaymentReport
};
