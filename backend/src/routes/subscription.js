/**
 * Suscripción del médico - CitaMed
 * Solo para el médico titular (la asistente no paga). Apagada con SUBSCRIPTIONS_ENABLED.
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { requireRoles } = require('../middleware/rbacMiddleware');
const subscriptionService = require('../services/subscriptionService');
const { isSubscriptionsEnabled } = require('../utils/subscriptionState');

const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Demasiados intentos. Espera unos minutos.' }
});

router.use(authenticateToken, requireRoles(['doctor']));

router.use((req, res, next) => {
  if (req.user.actingAssistantId) {
    return res.status(403).json({ success: false, message: 'Solo el médico puede ver o pagar su plan.' });
  }
  if (!isSubscriptionsEnabled()) return res.json({ success: true, data: { enabled: false } });
  return next();
});

const sendError = (res, error, fallback) => {
  const status = error.statusCode || 500;
  if (status >= 500) console.error('[subscription]', error);
  return res.status(status).json({ success: false, code: error.code, message: status >= 500 ? fallback : error.message });
};

router.get('/', async (req, res) => {
  try {
    return res.json({ success: true, data: await subscriptionService.getDoctorOverview(req.user.id) });
  } catch (error) { return sendError(res, error, 'No se pudo cargar tu plan'); }
});

router.post('/payments', reportLimiter, async (req, res) => {
  try {
    const payment = await subscriptionService.reportPayment(req.user.id, req.body || {});
    return res.status(201).json({ success: true, data: payment });
  } catch (error) { return sendError(res, error, 'No se pudo reportar el pago'); }
});

// Recibo en PDF de un pago propio ya aprobado
router.get('/payments/:id/receipt', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Pago no válido' });
    const { filename, pdf } = await require('../services/planReceiptService').getReceiptPdf(id, { ownerId: req.user.id });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(pdf);
  } catch (error) { return sendError(res, error, 'No se pudo generar el recibo'); }
});

module.exports = router;
