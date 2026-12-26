/**
 * Appointment Routes - CITAMED.VE
 * M03 - Gestion de Citas
 */

const express = require('express');
const router = express.Router();
const appointmentController = require('../controllers/appointmentController');
const { authenticateToken } = require('../middleware/auth');
const { requirePermission, requireRoles } = require('../middleware/rbacMiddleware');
const { allowAssistant } = require('../middleware/assistantAccess');
const { requireVerifiedDoctor } = require('../middleware/doctorVerification');
const { walkInValidator } = require('../validators/walkInValidator');
const { validationErrorHandler } = require('../middleware/validationErrorHandler');

// ==========================================
// RUTAS PUBLICAS (requieren autenticacion basica)
// ==========================================

/**
 * @swagger
 * /api/appointments/available-slots:
 *   get:
 *     tags: [Appointments]
 *     summary: Obtener slots disponibles
 *     parameters:
 *       - in: query
 *         name: doctorProfileId
 *         required: true
 *         schema:
 *           type: integer
 *       - in: query
 *         name: date
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 */
router.get(
  '/available-slots',
  authenticateToken,
  appointmentController.getAvailableSlots.bind(appointmentController)
);

// ==========================================
// RUTAS DE PACIENTE
// ==========================================

/**
 * @swagger
 * /api/appointments:
 *   post:
 *     tags: [Appointments]
 *     summary: Crear una nueva cita
 *     security:
 *       - bearerAuth: []
 */
router.post(
  '/',
  authenticateToken,
  allowAssistant('agenda'),
  (req, res, next) => {
    // Solo la asistente que actúa por un médico se salta este permiso; los demás roles siguen igual que antes
    if (req.user.actingAssistantId) {
      return next();
    }
    return requirePermission('appointments.create')(req, res, next);
  },
  appointmentController.create.bind(appointmentController)
);

/**
  * @swagger
  * /api/appointments/walk-in:
  *   post:
  *     tags: [Appointments]
  *     summary: Crear consulta médica sin cita previa (walk-in)
  *     security:
  *       - bearerAuth: []
  */
router.post(
  '/walk-in',
  authenticateToken,
  requireRoles(['doctor']),
  requireVerifiedDoctor,
  walkInValidator,
  validationErrorHandler,
  appointmentController.createWalkIn.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/my:
 *   get:
 *     tags: [Appointments]
 *     summary: Obtener mis citas
 *     security:
 *       - bearerAuth: []
 */
router.get(
  '/my',
  authenticateToken,
  allowAssistant('agenda'),
  appointmentController.getMyAppointments.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/patient-history/{patientId}:
 *   get:
 *     tags: [Appointments]
 *     summary: Obtener expediente mínimo del paciente para el médico
 */
router.get(
  '/patient-history/:patientId',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  appointmentController.getPatientHistory.bind(appointmentController)
);

// ==========================================
// RUTAS DE CONSULTA MEDICA (Espacio Clínico)
// ==========================================

/**
 * @route   PUT /api/appointments/:id/start
 * @desc    Iniciar consulta médica (cita de hoy en Caracas a in_progress)
 */
router.put(
  '/:id/start',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requireVerifiedDoctor,
  appointmentController.start.bind(appointmentController)
);

/**
 * @route   PUT /api/appointments/:id/clinical-note
 * @desc    Guardar borrador de nota clínica (SOAP, signos vitales, examen físico)
 */
router.put(
  '/:id/clinical-note',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requireVerifiedDoctor,
  appointmentController.saveClinicalNote.bind(appointmentController)
);

/**
 * @route   PUT /api/appointments/:id/complete
 * @desc    Finalizar consulta con notas, diagnóstico y datos clínicos
 */
router.put(
  '/:id/complete',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requireVerifiedDoctor,
  appointmentController.complete.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/{id}:
 *   get:
 *     tags: [Appointments]
 *     summary: Obtener detalle de una cita
 */
router.get(
  '/:id',
  authenticateToken,
  allowAssistant('agenda'),
  appointmentController.getById.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/{id}/cancel:
 *   put:
 *     tags: [Appointments]
 *     summary: Cancelar una cita
 */
router.put(
  '/:id/cancel',
  authenticateToken,
  allowAssistant('agenda'),
  appointmentController.cancel.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/{id}/reschedule:
 *   put:
 *     tags: [Appointments]
 *     summary: Reprogramar una cita
 */
router.put(
  '/:id/reschedule',
  authenticateToken,
  allowAssistant('agenda'),
  // Al moverla el consultorio queda confirmada: mismo requisito que confirmar. El paciente no pasa por aquí
  (req, res, next) => (req.user.role === 'doctor' ? requireVerifiedDoctor(req, res, next) : next()),
  appointmentController.reschedule.bind(appointmentController)
);

// ==========================================
// RUTAS DE DOCTOR
// ==========================================

/**
 * @swagger
 * /api/appointments/{id}/confirm:
 *   put:
 *     tags: [Appointments]
 *     summary: Confirmar una cita
 */
router.put(
  '/:id/confirm',
  authenticateToken,
  allowAssistant('agenda'),
  requirePermission('appointments.update'),
  appointmentController.confirm.bind(appointmentController)
);


/**
 * @swagger
 * /api/appointments/{id}/no-show:
 *   put:
 *     tags: [Appointments]
 *     summary: Marcar inasistencia del paciente
 */
router.put(
  '/:id/no-show',
  authenticateToken,
  allowAssistant('agenda'),
  requireRoles(['doctor', 'admin']),
  appointmentController.noShow.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/{id}/notes:
 *   put:
 *     tags: [Appointments]
 *     summary: Actualizar notas médicas y diagnóstico
 */
router.put(
  '/:id/notes',
  authenticateToken,
  requireRoles(['doctor', 'admin']),
  requireVerifiedDoctor,
  appointmentController.updateNotes.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/doctor/today:
 *   get:
 *     tags: [Appointments]
 *     summary: Obtener citas del dia para el doctor
 */
router.get(
  '/doctor/today',
  authenticateToken,
  allowAssistant('agenda'),
  requirePermission('appointments.read'),
  appointmentController.getDoctorToday.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/{id}/ai-consent:
 *   put:
 *     tags: [Appointments]
 *     summary: Registrar consentimiento del paciente para uso de IA
 */
router.put(
  '/:id/ai-consent',
  authenticateToken,
  requireRoles(['doctor']),
  requireVerifiedDoctor,
  appointmentController.setAiConsent.bind(appointmentController)
);

/**
 * @swagger
 * /api/appointments/{id}/confirmation-token:
 *   post:
 *     tags: [Appointments]
 *     summary: Generar o recuperar enlace de confirmación por WhatsApp
 */
router.post(
  '/:id/confirmation-token',
  authenticateToken,
  allowAssistant('agenda'),
  requireRoles(['doctor', 'admin']),
  appointmentController.getOrCreateConfirmationToken.bind(appointmentController)
);

module.exports = router;
