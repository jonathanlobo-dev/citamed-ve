/**
 * AppointmentController - CITAMED.VE
 * M03 - Gestion de Citas
 */

const appointmentService = require('../services/appointmentService');
const reminderService = require('../services/reminderService');
const auditService = require('../services/auditService');
const db = require('../models');
const { doctorTitle } = require('../utils/doctorTitle');

const { validateBookingInput, isDatabaseError, GENERIC_BOOKING_ERROR } = require('../utils/bookingInput');
const { todayCaracas } = require('../utils/dateCaracas');

const { Appointment, DoctorProfile } = db;

class AppointmentController {
  /**
   * GET /api/appointments/available-slots
   * Obtener slots disponibles para un doctor
   */
  async getAvailableSlots(req, res) {
    try {
      const { doctorProfileId, date, rescheduleId } = req.query;

      if (!doctorProfileId || !date) {
        return res.status(400).json({
          success: false,
          message: 'Se requiere doctorProfileId y date'
        });
      }

      const result = await appointmentService.getAvailableSlots(doctorProfileId, date, { rescheduleId });

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      console.error('[AppointmentController] getAvailableSlots error:', error);
      const status = error.statusCode || 500;
      res.status(status).json({
        success: false,
        message: status === 400 ? error.message : 'Error obteniendo slots disponibles'
      });
    }
  }

  /**
   * POST /api/appointments
   * Crear una nueva cita
   */
  async create(req, res) {
    try {
      const {
        doctorId,
        doctorProfileId,
        specialtyId,
        clinicId,
        locationId,
        appointmentDate,
        appointmentTime,
        appointmentType,
        reasonForVisit,
        symptoms,
        patientNotes,
        locationType,
        locationAddress
      } = req.body;

      // Datos mal escritos: mensaje claro, sin llegar a la base de datos (DEF-13)
      const invalid = validateBookingInput(req.body, todayCaracas());
      if (invalid) {
        return res.status(400).json({ success: false, code: invalid.code, message: invalid.message });
      }

      // Solo la asistente que actúa por un médico agenda para otro paciente, y únicamente
      // para pacientes que ya tuvieron una cita con ese médico. Los demás roles siguen como antes.
      const isAssistant = Boolean(req.user.actingAssistantId);
      let patientId = req.user.id;
      let targetDoctorId = doctorId;
      if (isAssistant) {
        patientId = Number(req.body.patientId);
        targetDoctorId = req.user.id;
        const hasHistory = patientId && await Appointment.findOne({
          where: { doctorId: targetDoctorId, patientId },
          attributes: ['id']
        });
        if (!hasHistory) {
          return res.status(403).json({
            success: false,
            message: 'Solo puedes agendar para pacientes que ya han tenido citas con el médico'
          });
        }
      }

      let targetDoctorProfileId = doctorProfileId || req.body.doctorProfileId;
      if (!targetDoctorProfileId && targetDoctorId) {
        const docProf = await DoctorProfile.findOne({ where: { userId: targetDoctorId } });
        targetDoctorProfileId = docProf?.id;
      }

      // Obtener fee del doctor
      const doctorProfile = targetDoctorProfileId ? await DoctorProfile.findByPk(targetDoctorProfileId) : null;
      const consultationFee = doctorProfile?.consultationFee || 0;

      // El médico de la cita sale SIEMPRE de su perfil, nunca del doctorId que mande el cliente
      // (antes se podía crear una cita a nombre de otro usuario y ese usuario la podía leer).
      if (!doctorProfile) {
        return res.status(400).json({ success: false, code: 'DOCTOR_REQUIRED', message: 'Indica el médico de la cita.' });
      }
      if (isAssistant && doctorProfile.userId !== targetDoctorId) {
        return res.status(403).json({ success: false, message: 'Solo puedes agendar citas del médico con el que trabajas.' });
      }
      targetDoctorId = doctorProfile.userId;

      // Un paciente no puede pedir cita a un médico que CitaMed aún no verificó (la reserva sin cuenta ya lo bloqueaba)
      if (req.user.role === 'patient' && doctorProfile && doctorProfile.isVerified !== true) {
        return res.status(400).json({ success: false, code: 'DOCTOR_NOT_VERIFIED', message: 'Este médico aún no recibe citas en CitaMed.' });
      }

      const appointment = await appointmentService.createAppointment({
        audience: isAssistant || req.user.role === 'doctor' ? 'staff' : 'patient',
        patientId,
        doctorId: targetDoctorId,
        doctorProfileId: targetDoctorProfileId,
        specialtyId: specialtyId || doctorProfile?.specialtyId,
        clinicId,
        locationId,
        appointmentDate,
        appointmentTime,
        appointmentType,
        reasonForVisit,
        symptoms,
        patientNotes,
        locationType,
        locationAddress,
        consultationFee
      });

      // Enviar confirmacion
      reminderService.sendAppointmentConfirmation(appointment);

      res.status(201).json({
        success: true,
        message: 'Cita creada exitosamente',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] create error:', error);
      if (error.code === 'SUBSCRIPTION_EXPIRED') {
        return res.status(403).json({ success: false, code: 'SUBSCRIPTION_EXPIRED', message: error.message });
      }
      res.status(400).json({
        success: false,
        message: isDatabaseError(error) ? GENERIC_BOOKING_ERROR : (error.message || GENERIC_BOOKING_ERROR)
      });
    }
  }

  /**
   * POST /api/appointments/walk-in
   * Crear consulta médica sin cita previa (walk-in)
   */
  async createWalkIn(req, res) {
    try {
      const doctorUserId = req.user.id;
      const result = await appointmentService.createWalkInAppointment(doctorUserId, req.body);
      res.status(201).json({
        success: true,
        appointment: result.appointment,
        patient: result.patient,
        linkedExisting: result.linkedExisting
      });
    } catch (error) {
      console.error('[AppointmentController] createWalkIn error:', error);
      const status = error.statusCode || 400;
      res.status(status).json({
        success: false,
        ...(error.code === 'SUBSCRIPTION_EXPIRED' ? { code: error.code } : {}),
        message: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/confirm
   * Confirmar una cita
   */
  async confirm(req, res) {
    try {
      const { id } = req.params;
      const confirmedBy = req.user.role;

      const appointment = await appointmentService.confirmAppointment(id, confirmedBy, req.user);

      res.json({
        success: true,
        message: 'Cita confirmada',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] confirm error:', error);
      res.status(error.statusCode || 400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/cancel
   * Cancelar una cita
   */
  async cancel(req, res) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const cancelledBy = req.user.role === 'doctor' ? 'doctor' : 'patient';

      const appointment = await appointmentService.cancelAppointment(id, cancelledBy, reason, req.user);

      // Notificar
      reminderService.sendCancellationNotification(appointment, cancelledBy);

      res.json({
        success: true,
        message: 'Cita cancelada',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] cancel error:', error);
      res.status(error.statusCode || 400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/reschedule
   * Reprogramar una cita
   */
  async reschedule(req, res) {
    try {
      const { id } = req.params;
      const { newDate, newTime, reason } = req.body;

      if (!newDate || !newTime) {
        return res.status(400).json({
          success: false,
          message: 'Se requiere newDate y newTime'
        });
      }

      const newAppointment = await appointmentService.rescheduleAppointment(
        id,
        newDate,
        newTime,
        reason,
        req.user
      );

      // Correo al paciente: distinto si la movió él o si la movió el consultorio
      if (req.user.role === 'patient') reminderService.sendAppointmentConfirmation(newAppointment);
      else reminderService.sendMovedNotification(newAppointment, reason);

      res.json({
        success: true,
        message: 'Cita reprogramada exitosamente',
        data: newAppointment
      });
    } catch (error) {
      console.error('[AppointmentController] reschedule error:', error);
      res.status(error.statusCode || 400).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * GET /api/appointments/my
   * Obtener citas del usuario actual
   */
  async getMyAppointments(req, res) {
    try {
      const userId = req.user.id;
      const userRole = req.user.role;
      const { page, limit = 10, upcoming, all } = req.query;

      let appointments;

      // Si se solicitan todas las citas del paciente (para tabs de Mis Citas)
      if (all === 'true' || upcoming === 'all' || (!upcoming && !page)) {
        if (userRole === 'patient') {
          appointments = await appointmentService.getPatientAllAppointments(userId);
          return res.json({
            success: true,
            data: appointments
          });
        }
      }

      if (upcoming === 'true') {
        if (userRole === 'patient') {
          appointments = await appointmentService.getPatientUpcomingAppointments(userId);
        } else if (userRole === 'doctor') {
          appointments = await appointmentService.getDoctorDayAppointments(userId);
        }

        return res.json({
          success: true,
          data: appointments
        });
      }

      // Historial paginado
      const history = await appointmentService.getPatientAppointmentHistory(
        userId,
        parseInt(page || 1),
        parseInt(limit)
      );

      res.json({
        success: true,
        data: history
      });
    } catch (error) {
      console.error('[AppointmentController] getMyAppointments error:', error);
      res.status(500).json({
        success: false,
        message: 'Error obteniendo citas',
        error: error.message
      });
    }
  }

  /**
   * GET /api/appointments/:id
   * Obtener detalle de una cita
   */
  async getById(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user.id;

      const appointment = await Appointment.findByPk(id, {
        include: [
          { model: db.User, as: 'patient', attributes: ['id', 'firstName', 'lastName', 'email', 'phone'] },
          { model: db.User, as: 'doctor', attributes: ['id', 'firstName', 'lastName', 'gender', 'email'] },
          {
            model: db.DoctorProfile,
            as: 'doctorProfile',
            include: [{ model: db.Specialty, as: 'specialty' }]
          }
        ]
      });

      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: 'Cita no encontrada'
        });
      }

      // Verificar acceso
      if (appointment.patientId !== userId && appointment.doctorId !== userId && req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          message: 'No tienes acceso a esta cita'
        });
      }

      res.json({
        success: true,
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] getById error:', error);
      res.status(500).json({
        success: false,
        message: 'Error obteniendo cita',
        error: error.message
      });
    }
  }

  /**
   * GET /api/appointments/doctor/today
   * Obtener citas del dia para el doctor actual
   */
  async getDoctorToday(req, res) {
    try {
      const doctorId = req.user.id;
      const { date, startDate, endDate, includeCancelled } = req.query;

      const appointments = await appointmentService.getDoctorAppointments(
        doctorId,
        { date, startDate, endDate, includeCancelled }
      );

      res.json({
        success: true,
        data: appointments
      });
    } catch (error) {
      console.error('[AppointmentController] getDoctorToday error:', error);
      res.status(500).json({
        success: false,
        message: 'Error obteniendo citas del dia',
        error: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/start
   * Iniciar una consulta médica
   */
  async start(req, res) {
    try {
      const { id } = req.params;
      const appointment = await appointmentService.startConsultation(id, req.user, { arrived: req.body?.arrived === true });
      res.json({
        success: true,
        message: 'Consulta iniciada exitosamente',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] start error:', error);
      const status = error.statusCode || 400;
      res.status(status).json({
        success: false,
        ...(error.code ? { code: error.code } : {}),
        message: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/clinical-note
   * Guardar borrador de nota clínica
   */
  async saveClinicalNote(req, res) {
    try {
      const { id } = req.params;
      const { soapNote, vitalSigns, physicalExam, doctorNotes } = req.body;
      const appointment = await appointmentService.saveClinicalNote(id, req.user, {
        soapNote,
        vitalSigns,
        physicalExam,
        doctorNotes
      });
      res.json({
        success: true,
        message: 'Nota clínica guardada exitosamente',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] saveClinicalNote error:', error);
      const status = error.statusCode || 400;
      res.status(status).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/complete
   * Completar una consulta con notas, diagnóstico y datos clínicos
   */
  async complete(req, res) {
    try {
      const { id } = req.params;
      const { doctorNotes, diagnosis, treatment, actualDuration, soapNote, vitalSigns, physicalExam } = req.body;
      const appointment = await appointmentService.completeAppointment(id, req.user, {
        doctorNotes,
        diagnosis,
        treatment,
        actualDuration,
        soapNote,
        vitalSigns,
        physicalExam
      });
      res.json({
        success: true,
        message: 'Consulta completada exitosamente',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] complete error:', error);
      const status = error.statusCode || 400;
      res.status(status).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/no-show
   * Marcar inasistencia del paciente
   */
  async noShow(req, res) {
    try {
      const { id } = req.params;
      const appointment = await appointmentService.markAppointmentNoShow(id, req.user);
      res.json({
        success: true,
        message: 'Cita marcada como no asistió',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] noShow error:', error);
      const status = error.statusCode || 400;
      res.status(status).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/notes
   * Actualizar notas y diagnóstico de la cita
   */
  async updateNotes(req, res) {
    try {
      const { id } = req.params;
      const { doctorNotes, diagnosis } = req.body;
      const appointment = await appointmentService.updateAppointmentNotes(id, req.user, {
        doctorNotes,
        diagnosis
      });
      res.json({
        success: true,
        message: 'Notas de la cita actualizadas',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] updateNotes error:', error);
      const status = error.statusCode || 400;
      res.status(status).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * GET /api/appointments/patient-history/:patientId
   * Obtener expediente mínimo del paciente para el médico
   */
  async getPatientHistory(req, res) {
    try {
      const { patientId } = req.params;
      const history = await appointmentService.getPatientHistory(patientId, req.user);
      res.json({
        success: true,
        data: history
      });
    } catch (error) {
      console.error('[AppointmentController] getPatientHistory error:', error);
      const status = error.statusCode || 400;
      res.status(status).json({
        success: false,
        message: error.message
      });
    }
  }

  /**
   * PUT /api/appointments/:id/ai-consent
   * Registra el consentimiento informado del paciente para el uso de IA
   */
  async setAiConsent(req, res) {
    try {
      const { id } = req.params;
      const appointment = await Appointment.findByPk(id);

      if (!appointment) {
        return res.status(404).json({
          success: false,
          code: 'APPOINTMENT_NOT_FOUND',
          message: 'Cita no encontrada'
        });
      }

      if (appointment.doctorId !== req.user.id) {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          message: 'No tienes permiso para registrar consentimiento en esta cita'
        });
      }

      if (appointment.status !== 'confirmed' && appointment.status !== 'in_progress') {
        return res.status(409).json({
          success: false,
          code: 'INVALID_STATUS',
          message: `No se puede registrar consentimiento para una cita en estado '${appointment.status}'`
        });
      }

      appointment.aiConsentAt = new Date();
      await appointment.save();

      await auditService.log({
        userId: req.user.id,
        action: 'appointment.ai_consent',
        entityType: 'appointment',
        entityId: appointment.id,
        details: { aiConsentAt: appointment.aiConsentAt }
      });

      return res.json({
        success: true,
        message: 'Consentimiento para uso de IA registrado exitosamente',
        data: appointment
      });
    } catch (error) {
      console.error('[AppointmentController] setAiConsent error:', error.message);
      return res.status(500).json({
        success: false,
        message: 'Error al registrar consentimiento para IA',
        error: error.message
      });
    }
  }

  /**
   * POST /api/appointments/:id/confirmation-token
   * Genera o recupera el token de confirmación de asistencia para enviar por WhatsApp
   */
  async getOrCreateConfirmationToken(req, res) {
    try {
      const { id } = req.params;
      const crypto = require('crypto');
      const { Appointment, User, DoctorProfile, Specialty } = require('../models');

      const appointment = await Appointment.findByPk(id, {
        include: [
          {
            model: User,
            as: 'patient',
            attributes: ['id', 'firstName', 'lastName', 'phone']
          },
          {
            model: User,
            as: 'doctor',
            attributes: ['id', 'firstName', 'lastName', 'gender']
          },
          {
            model: DoctorProfile,
            as: 'doctorProfile',
            attributes: ['clinicName', 'clinicAddress', 'city']
          },
          {
            model: Specialty,
            as: 'specialty',
            attributes: ['id', 'name']
          }
        ]
      });

      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: 'Cita no encontrada.'
        });
      }

      // El médico o asistente solo puede gestionar citas de ese médico (req.user.id es el doctorId gracias a allowAssistant)
      if (req.user.role === 'doctor' && appointment.doctorId !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'No tienes permiso para gestionar esta cita.'
        });
      }

      if (!appointment.confirmationToken) {
        appointment.confirmationToken = crypto.randomBytes(20).toString('hex');
        await appointment.save();
      }

      // Generar texto y URL de WhatsApp
      const rawPhone = appointment.patient?.phone || '';
      let phoneDigits = String(rawPhone).replace(/\D/g, '');
      if (phoneDigits.startsWith('0')) {
        phoneDigits = '58' + phoneDigits.slice(1);
      } else if (!phoneDigits.startsWith('58') && phoneDigits.length === 10) {
        phoneDigits = '58' + phoneDigits;
      }

      const clientOrigin = process.env.FRONTEND_URL || req.headers.origin || 'http://localhost:5175';
      const confirmLink = `${clientOrigin}/cita/${appointment.confirmationToken}`;
      const clinicStr = appointment.doctorProfile?.clinicName ? ` en ${appointment.doctorProfile.clinicName}` : '';
      const doctorStr = appointment.doctor ? `${doctorTitle(appointment.doctor.gender)} ${appointment.doctor.firstName} ${appointment.doctor.lastName}` : 'tu médico';
      const patientStr = appointment.patient ? `Hola ${appointment.patient.firstName}, ` : 'Hola, ';

      const timeStr = appointment.appointmentTime ? appointment.appointmentTime.slice(0, 5) : '';
      const waText = `${patientStr}te recordamos tu cita médica con ${doctorStr} el ${appointment.appointmentDate} a las ${timeStr}${clinicStr}. Por favor confirma tu asistencia o avísanos si no podrás ir desde este enlace: ${confirmLink}`;

      const whatsappUrl = phoneDigits
        ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(waText)}`
        : `https://wa.me/?text=${encodeURIComponent(waText)}`;

      return res.json({
        success: true,
        data: {
          token: appointment.confirmationToken,
          confirmLink,
          whatsappUrl,
          message: waText,
          patientPhone: rawPhone,
          confirmedVia: appointment.confirmedVia,
          status: appointment.status
        }
      });
    } catch (error) {
      console.error('[AppointmentController] getOrCreateConfirmationToken error:', error);
      return res.status(500).json({
        success: false,
        message: 'Error al generar enlace de confirmación',
        error: error.message
      });
    }
  }
}

module.exports = new AppointmentController();
