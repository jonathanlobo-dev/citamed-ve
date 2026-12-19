/**
 * admin.js - CITAMED.VE
 * M01 / Semana 7 - Rutas del panel de Superadministración
 */

const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticateToken } = require('../middleware/auth');
const { requireRoles } = require('../middleware/rbacMiddleware');
const exchangeRateService = require('../services/exchangeRateService');
const auditService = require('../services/auditService');
const accountService = require('../services/accountService');
const db = require('../models');
const { serializePlan, validatePlanUpdate } = require('../utils/plans');
const { pickValidLimits, validateLimitsInput } = require('../utils/planAccess');

// Todas las rutas requieren autenticación y rol de administrador
router.use(authenticateToken, requireRoles(['admin']));

// Tasa oficial BCV: vigente, historial, actualización inmediata y corrección manual
router.get('/exchange-rate', async (req, res) => {
  try {
    const [current, history] = await Promise.all([
      exchangeRateService.getAll(),
      exchangeRateService.getHistory({ pair: 'USD/VES', days: 30 })
    ]);
    return res.json({ success: true, data: { current, history } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error al obtener la tasa BCV' });
  }
});

router.post('/exchange-rate/sync', async (req, res) => {
  try {
    const result = await exchangeRateService.sync({ force: true });
    const current = await exchangeRateService.getAll();
    return res.json({ success: true, data: { result, current } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'No se pudo actualizar la tasa BCV' });
  }
});

router.post('/exchange-rate/manual', async (req, res) => {
  try {
    const row = await exchangeRateService.setManual({
      pair: req.body.pair || 'USD/VES',
      rate: req.body.rate,
      userId: req.user.id
    });
    try {
      await auditService.log({
        userId: req.user.id,
        action: 'exchange_rate_manual',
        entityType: 'exchange_rate',
        entityId: null,
        details: { pair: row.pair, rate: row.rate }
      });
    } catch (e) { /* la auditoría no debe impedir la corrección */ }
    return res.json({ success: true, data: row });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, message: error.message });
  }
});

// Solicitudes de cambio de datos protegidos (nombre, cédula, MPPS)
router.get('/change-requests', async (req, res) => {
  try {
    const data = await accountService.listChangeRequests(req.query);
    return res.json({ success: true, data });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
});
router.put('/change-requests/:id/review', async (req, res) => {
  try {
    const data = await accountService.reviewChangeRequest(parseInt(req.params.id, 10), req.user, req.body || {});
    return res.json({ success: true, data });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, code: error.code, message: error.message });
  }
});

// Planes de suscripción del médico (solo datos: todavía no se cobra ni se bloquea por plan)
router.get('/plans', async (req, res) => {
  try {
    const plans = await db.Plan.findAll({ order: [['sortOrder', 'ASC'], ['id', 'ASC']] });
    return res.json({ success: true, data: plans.map(serializePlan) });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error al obtener los planes' });
  }
});

router.put('/plans/:id', async (req, res) => {
  try {
    const plan = await db.Plan.findByPk(req.params.id);
    if (!plan) return res.status(404).json({ success: false, message: 'Plan no encontrado' });
    const { errors, values } = validatePlanUpdate(req.body || {});
    if (errors.length) return res.status(400).json({ success: false, message: errors[0], errors });
    const before = serializePlan(plan);
    await plan.update(values);
    const after = serializePlan(plan);
    try {
      await auditService.log({
        userId: req.user.id,
        action: 'plan.updated',
        resource: 'plan',
        resourceId: plan.id,
        changesBefore: before,
        changesAfter: after
      });
    } catch (e) { /* la auditoría no debe impedir guardar el plan */ }
    return res.json({ success: true, data: after });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'No se pudo guardar el plan' });
  }
});

// Suscripciones: pagos por revisar, estado del médico y datos de pago de CitaMed (apagado con SUBSCRIPTIONS_ENABLED)
const subscriptionService = require('../services/subscriptionService');
const subscriptionsOn = (req, res, next) => (
  require('../utils/subscriptionState').isSubscriptionsEnabled() ? next() : res.json({ success: true, data: { enabled: false } })
);
const subError = (res, error, fallback) => {
  const status = error.statusCode || 500;
  if (status >= 500) console.error('[admin/subscriptions]', error);
  return res.status(status).json({ success: false, code: error.code, message: status >= 500 ? fallback : error.message });
};
const auditSub = async (req, action, resourceId, after) => {
  try {
    await auditService.log({ userId: req.user.id, action, resource: 'subscription', resourceId, changesAfter: after });
  } catch (e) { /* la auditoría no debe impedir la acción */ }
};

router.get('/subscriptions/payments', subscriptionsOn, async (req, res) => {
  try {
    return res.json({ success: true, data: await subscriptionService.listPayments({ status: req.query.status || 'pending' }) });
  } catch (error) { return subError(res, error, 'No se pudieron cargar los pagos'); }
});

router.post('/subscriptions/payments/:id/approve', subscriptionsOn, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Pago no válido' });
    const data = await subscriptionService.approvePayment(id, req.user.id);
    await auditSub(req, 'subscription.payment_approved', id, data);
    return res.json({ success: true, data });
  } catch (error) { return subError(res, error, 'No se pudo aprobar el pago'); }
});

router.post('/subscriptions/payments/:id/reject', subscriptionsOn, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Pago no válido' });
    const data = await subscriptionService.rejectPayment(id, req.user.id, (req.body || {}).reason);
    await auditSub(req, 'subscription.payment_rejected', id, data);
    return res.json({ success: true, data });
  } catch (error) { return subError(res, error, 'No se pudo rechazar el pago'); }
});

router.get('/subscriptions/payments/:id/receipt', subscriptionsOn, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Pago no válido' });
    const { filename, pdf } = await require('../services/planReceiptService').getReceiptPdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(pdf);
  } catch (error) { return subError(res, error, 'No se pudo generar el recibo'); }
});

router.post('/subscriptions/payments/:id/receipt/email', subscriptionsOn, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Pago no válido' });
    const { sent } = await require('../services/planReceiptService').sendReceiptEmail(id);
    if (!sent) return res.status(503).json({ success: false, message: 'El correo no salió. Descarga el recibo y envíalo por otra vía.' });
    await auditSub(req, 'subscription.receipt_resent', id, {});
    return res.json({ success: true });
  } catch (error) { return subError(res, error, 'No se pudo reenviar el recibo'); }
});

router.get('/subscriptions/doctors/:id', subscriptionsOn, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Médico no válido' });
    return res.json({ success: true, data: await subscriptionService.getDoctorSubscriptionForAdmin(id) });
  } catch (error) { return subError(res, error, 'No se pudo leer la suscripción'); }
});

router.get('/subscriptions/payment-info', async (req, res) => {
  try {
    return res.json({ success: true, data: await subscriptionService.getPaymentInfo() });
  } catch (error) { return subError(res, error, 'No se pudieron cargar los datos de pago'); }
});

router.put('/subscriptions/payment-info', async (req, res) => {
  try {
    const data = await subscriptionService.setPaymentInfo(req.body || {}, req.user.id);
    await auditSub(req, 'subscription.payment_info_updated', 'payment_info', { fieldsFilled: Object.keys(data).filter((k) => data[k]) });
    return res.json({ success: true, data });
  } catch (error) { return subError(res, error, 'No se pudieron guardar los datos de pago'); }
});

// Plan de un médico y sus excepciones de límites (todo queda en auditoría)
router.get('/doctors/:id/plan', async (req, res) => {
  try {
    const doctorId = parseInt(req.params.id, 10);
    const profile = await db.DoctorProfile.findOne({ where: { userId: doctorId }, attributes: ['id', 'planId', 'planOverrides'] });
    if (!profile) return res.status(404).json({ success: false, message: 'Médico no encontrado' });
    const { getPlanContext } = require('../services/doctorPlanService');
    const ctx = await getPlanContext(doctorId);
    return res.json({ success: true, data: { doctorId, planId: profile.planId || 'basico', overrides: ctx.overrides, effectiveLimits: ctx.limits } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'No se pudo leer el plan del médico' });
  }
});

router.put('/doctors/:id/plan', async (req, res) => {
  try {
    const doctorId = parseInt(req.params.id, 10);
    if (!doctorId) return res.status(400).json({ success: false, message: 'Indica el médico.' });
    const body = req.body || {};
    const profile = await db.DoctorProfile.findOne({ where: { userId: doctorId }, attributes: ['id', 'userId', 'planId', 'planOverrides'] });
    if (!profile) return res.status(404).json({ success: false, message: 'Médico no encontrado' });

    const before = { planId: profile.planId || 'basico', overrides: pickValidLimits(profile.planOverrides) };
    const patch = {};

    if (body.planId !== undefined) {
      const planId = typeof body.planId === 'string' ? body.planId.trim() : '';
      const plan = planId ? await db.Plan.findByPk(planId) : null;
      if (!plan) return res.status(400).json({ success: false, message: 'Ese plan no existe.' });
      patch.planId = plan.id;
    }
    if (body.overrides !== undefined) {
      const { errors, values, removed } = validateLimitsInput(body.overrides, { partial: true });
      if (errors.length) return res.status(400).json({ success: false, message: errors[0], errors });
      const next = { ...before.overrides, ...values };
      removed.forEach((k) => delete next[k]);
      patch.planOverrides = next;
    }
    if (!Object.keys(patch).length) return res.status(400).json({ success: false, message: 'No hay nada que cambiar.' });

    await profile.update(patch);
    const after = { planId: profile.planId || 'basico', overrides: pickValidLimits(profile.planOverrides) };
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      try {
        await auditService.log({
          userId: req.user.id,
          action: 'doctor.plan_changed',
          resource: 'doctor_profile',
          resourceId: profile.id,
          changesBefore: before,
          changesAfter: after,
          metadata: { doctorUserId: doctorId }
        });
      } catch (e) { /* la auditoría no debe impedir el cambio de plan */ }
    }
    const { getPlanContext } = require('../services/doctorPlanService');
    const ctx = await getPlanContext(doctorId);
    return res.json({ success: true, data: { doctorId, planId: after.planId, overrides: after.overrides, effectiveLimits: ctx.limits } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'No se pudo cambiar el plan' });
  }
});

// Resumen y métricas de plataforma
router.get('/overview', adminController.getOverview.bind(adminController));

// Gestión de usuarios
router.get('/users', adminController.getUsers.bind(adminController));
router.get('/users/:id', adminController.getUserById.bind(adminController));
router.put('/users/:id/status', adminController.updateUserStatus.bind(adminController));

// Listado de médicos para el superadmin
router.get('/doctors', adminController.getDoctors.bind(adminController));

// Configuración y monitoreo de IA
router.get('/ai/config', adminController.getAiConfig.bind(adminController));
router.put('/ai/config', adminController.updateAiConfig.bind(adminController));
router.post('/ai/test', adminController.testAiConnection.bind(adminController));
router.get('/ai/models', adminController.getAiModels.bind(adminController));
router.post('/ai/models', adminController.getAiModels.bind(adminController));
router.get('/ai/usage', adminController.getAiUsage.bind(adminController));

module.exports = router;
