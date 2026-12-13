/**
 * assistants.js - CITAMED.VE
 * Semana 9 / Bloque A - Rutas para gestión de asistentes y vinculación con médicos
 */

const express = require('express');
const router = express.Router();
const assistantController = require('../controllers/assistantController');
const { authenticateToken } = require('../middleware/auth');
const { requireRoles } = require('../middleware/rbacMiddleware');
const { requirePlanFeature } = require('../middleware/planLimits');
const rateLimit = require('express-rate-limit');

// Enlace de activación (público): pocas peticiones por IP para evitar adivinar tokens
const inviteLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Demasiados intentos. Intenta de nuevo en unos minutos.' } });

// ==========================================
// RUTAS PÚBLICAS (activación desde el correo); van antes de las rutas con :linkId
// ==========================================
router.get('/invitation/:token', inviteLimiter, assistantController.getInvitation.bind(assistantController));
router.post('/invitation/:token/activate', inviteLimiter, assistantController.activateInvitation.bind(assistantController));

// ==========================================
// RUTAS DEL MÉDICO (Gestión de sus asistentes)
// ==========================================

// Listar asistentes del médico
router.get(
  '/',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requirePlanFeature('assistant'),
  assistantController.getMyAssistants.bind(assistantController)
);

// Invitar a una asistente por correo
router.post(
  '/invite',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requirePlanFeature('assistant'),
  assistantController.inviteAssistant.bind(assistantController)
);

// Reenviar invitación pendiente (genera un enlace nuevo)
router.post(
  '/:linkId/resend-invite',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requirePlanFeature('assistant'),
  assistantController.resendInvite.bind(assistantController)
);

// Actualizar permisos de una asistente
router.put(
  '/:linkId/permissions',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requirePlanFeature('assistant'),
  assistantController.updatePermissions.bind(assistantController)
);

// Revocar vínculo con una asistente
router.delete(
  '/:linkId',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requirePlanFeature('assistant'),
  assistantController.revokeAssistant.bind(assistantController)
);

// ==========================================
// RUTAS DE LA ASISTENTE (Gestión de sus médicos)
// ==========================================

// Listar médicos con los que la asistente tiene vínculo
router.get(
  '/my-doctors',
  authenticateToken,
  requireRoles(['assistant', 'admin']),
  assistantController.getMyDoctors.bind(assistantController)
);

// Aceptar invitación de un médico
router.post(
  '/:linkId/accept',
  authenticateToken,
  requireRoles(['assistant', 'admin']),
  assistantController.acceptInvitation.bind(assistantController)
);

// Rechazar invitación de un médico
router.post(
  '/:linkId/decline',
  authenticateToken,
  requireRoles(['assistant', 'admin']),
  assistantController.declineInvitation.bind(assistantController)
);

module.exports = router;
