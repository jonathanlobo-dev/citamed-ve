/**
 * AppointmentService - CITAMED.VE
 * M03 - Gestion de Citas
 *
 * Servicio para crear, modificar y gestionar citas medicas
 */

const { Op } = require('sequelize');
const db = require('../models');
const { createShareKey } = require('../utils/shareKey');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { todayCaracas, nowTimeCaracas } = require('../utils/dateCaracas');
const { findPatientOverlap, OVERLAP_MESSAGE, INACTIVE_STATUSES } = require('../utils/patientOverlap');
const { validateClinicalNoteData } = require('../utils/clinicalNote');
const { actorOf } = require('../utils/statusHistory');
const { isRealDate } = require('../utils/bookingInput');
const { normalizeCedula, normalizePhoneVE } = require('../utils/identity');
const auditService = require('./auditService');
const notificationService = require('./notificationService');
const { hasPassed } = require('../utils/appointmentPast');
const { movedByClinicText } = require('../utils/notificationText');

const {
  Appointment,
  User,
  DoctorProfile,
  PatientProfile,
  DoctorAvailability,
  AvailabilityOverride,
  WaitingQueue,
  Specialty,
  Clinic,
  ClinicLocation,
  ClinicDoctor
} = db;

class AppointmentService {
  /**
   * Obtener slots disponibles para un doctor en una fecha
   */
  async getAvailableSlots(doctorProfileId, date, { rescheduleId = null } = {}) {
    // Parsear YYYY-MM-DD en hora LOCAL (new Date('YYYY-MM-DD') lo interpreta como UTC
    // y getDay() se evalua en hora local => desfase de un dia para Venezuela UTC-4)
    if (!isRealDate(date)) {
      const err = new Error('La fecha no es válida. Usa el formato AAAA-MM-DD.');
      err.statusCode = 400;
      throw err;
    }
    const [year, month, day] = date.split('-').map(Number);
    const dateObj = new Date(year, month - 1, day);
    const dayOfWeek = dateObj.getDay();

    // Suscripción vencida: sin horarios (mismo motivo neutro que la reserva). Mover una cita que ya
    // existe con este médico sí se permite: por eso se comprueba que la cita sea suya.
    const isReschedule = async () => Number(rescheduleId) > 0
      && (await Appointment.count({ where: { id: Number(rescheduleId), doctorProfileId } })) > 0;
    if (require('../utils/subscriptionState').isSubscriptionsEnabled() && !(await isReschedule())) {
      const subscriptionService = require('./subscriptionService');
      const prof = await DoctorProfile.findByPk(doctorProfileId, { attributes: ['userId'] });
      if (prof) {
        try { await subscriptionService.assertCanReceiveAppointments(prof.userId, 'patient'); } catch (e) {
          if (e.code === 'SUBSCRIPTION_EXPIRED') return { available: false, code: 'SUBSCRIPTION_EXPIRED', reason: e.message, slots: [] };
          throw e;
        }
      }
    }

    // 1. Verificar overrides
    const override = await AvailabilityOverride.getForDate(doctorProfileId, date);

    if (override) {
      if (override.overrideType === 'unavailable' ||
          override.overrideType === 'vacation' ||
          override.overrideType === 'holiday') {
        return {
          available: false,
          reason: override.reason || 'El doctor no esta disponible en esta fecha',
          slots: []
        };
      }

      // Horario personalizado
      if (override.overrideType === 'custom_hours') {
        return this._generateSlotsFromOverride(doctorProfileId, date, override);
      }
    }

    // 2. Obtener disponibilidad regular
    const availabilities = await DoctorAvailability.findAll({
      where: {
        doctorProfileId,
        dayOfWeek,
        isActive: true
      },
      order: [['startTime', 'ASC']]
    });

    if (availabilities.length === 0) {
      return {
        available: false,
        reason: 'El doctor no atiende este dia de la semana',
        slots: []
      };
    }

    // 3. Obtener citas existentes
    const existingAppointments = await Appointment.findAll({
      where: {
        doctorProfileId,
        appointmentDate: date,
        status: {
          [Op.notIn]: ['cancelled_patient', 'cancelled_doctor', 'no_show', 'rescheduled']
        }
      },
      attributes: ['appointmentTime', 'duration', 'endTime']
    });

    const bookedSlots = existingAppointments.map(apt => {
      const start = apt.appointmentTime ? apt.appointmentTime.slice(0, 5) : '';
      const rawEnd = apt.endTime || this._calculateEndTime(apt.appointmentTime, apt.duration);
      const end = rawEnd ? rawEnd.slice(0, 5) : '';
      return { start, end };
    });

    // Calcular fecha y hora actual en Venezuela (UTC-4) con helper centralizado
    const todayStr = todayCaracas();
    const currentTimeStr = nowTimeCaracas();

    // 4. Generar slots disponibles
    const allSlots = [];
    for (const availability of availabilities) {
      const slots = availability.generateSlots(dateObj, bookedSlots);
      for (const slot of slots) {
        if (!slot.available) continue;
        // Descartar fechas en el pasado
        if (date < todayStr) continue;
        // Si la fecha consultada es hoy, descartar horarios que ya pasaron
        if (date === todayStr && slot.start <= currentTimeStr) continue;
        allSlots.push(slot);
      }
    }

    // Sin horarios, siempre con un motivo legible (antes llegaba vacío y el paciente veía un mensaje en blanco)
    let reason;
    if (allSlots.length === 0) {
      reason = date < todayStr
        ? 'Esa fecha ya pasó. Elige una fecha de hoy en adelante.'
        : 'No quedan horarios disponibles en esa fecha.';
    }

    return {
      available: allSlots.length > 0,
      slots: allSlots,
      date,
      doctorProfileId,
      ...(reason ? { reason } : {})
    };
  }

  /**
   * Crear una nueva cita
   * Automáticamente crea entrada en la cola virtual con posición basada en hora de cita
   * Usa transacción para prevenir double-booking (race condition)
   */
  async createAppointment(data) {
    const {
      patientId,
      doctorId,
      doctorProfileId,
      specialtyId,
      clinicId: rawClinicId,
      locationId: rawLocationId,
      appointmentDate,
      appointmentTime,
      appointmentType = 'first_consultation',
      reasonForVisit,
      symptoms = [],
      patientNotes,
      locationType = 'clinic',
      locationAddress,
      consultationFee = 0
    } = data;

    // Médico con la suscripción vencida: no recibe citas nuevas (apagado por SUBSCRIPTIONS_ENABLED)
    await require('./subscriptionService').assertCanReceiveAppointments(doctorId, data.audience || 'patient');

    // Resolver clinicId y locationId si no vienen en la petición
    let clinicId = rawClinicId || null;
    let locationId = rawLocationId || null;

    if (!clinicId && doctorId) {
      try {
        const assignment = await ClinicDoctor.findOne({
          where: { doctorId, isActive: true },
          order: [['id', 'ASC']]
        });
        if (assignment) {
          clinicId = assignment.clinicId;
          locationId = locationId || assignment.locationId;
        }
      } catch (err) {
        console.warn('⚠️ No se pudo obtener la clínica del médico para la cita:', err.message);
      }
    }

    // 1. Verificar disponibilidad inicial (sin transacción para UX rápida)
    const availability = await this.getAvailableSlots(doctorProfileId, appointmentDate);

    if (!availability.available) {
      throw new Error(availability.reason || 'No hay horarios disponibles en esa fecha.');
    }

    const isSlotAvailable = availability.slots.some(
      slot => slot.start === appointmentTime && slot.available
    );

    if (!isSlotAvailable) {
      throw new Error('El horario seleccionado no esta disponible');
    }

    // 2. Obtener duracion del slot
    const slotInfo = availability.slots.find(s => s.start === appointmentTime);
    const duration = slotInfo ? slotInfo.duration : 30;

    // 3. Usar transacción para prevenir race condition (double booking)
    const transaction = await db.sequelize.transaction();

    try {
      // 3.1 Verificar nuevamente dentro de la transacción (con lock)
      const existingAppointment = await Appointment.findOne({
        where: {
          doctorProfileId,
          appointmentDate,
          appointmentTime,
          status: {
            [Op.notIn]: ['cancelled_patient', 'cancelled_doctor', 'no_show', 'rescheduled']
          }
        },
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      // Sin rollback aquí: el catch de abajo deshace la transacción (hacerlo dos veces tapaba el mensaje)
      if (existingAppointment) {
        throw new Error('Este horario acaba de ser reservado por otro paciente. Por favor selecciona otro horario.');
      }

      // 3.1b El paciente no puede tener otra cita que se cruce (aunque sea con otro médico)
      const patientDay = await Appointment.findAll({
        where: { patientId, appointmentDate, status: { [Op.notIn]: INACTIVE_STATUSES } },
        attributes: ['id', 'appointmentTime', 'duration', 'status'],
        transaction
      });
      if (findPatientOverlap(patientDay, appointmentTime, duration)) {
        throw new Error(OVERLAP_MESSAGE);
      }

      // 3.2 Crear la cita
      const appointment = await Appointment.create({
        patientId,
        doctorId,
        doctorProfileId,
        specialtyId,
        clinicId,
        locationId,
        appointmentDate,
        appointmentTime,
        duration,
        appointmentType,
        reasonForVisit,
        symptoms,
        patientNotes,
        locationType,
        locationAddress,
        consultationFee,
        status: 'pending'
      }, { transaction });

      // 4. Crear entrada en la cola virtual automáticamente
      // La posición se calcula por hora de cita, con orden de booking como desempate
      try {
        const queueResult = await WaitingQueue.addToQueueByAppointmentTime({
          id: appointment.id,
          doctorId,
          patientId,
          appointmentDate,
          appointmentTime,
          duration,
          createdAt: appointment.createdAt // Para desempate por orden de booking
        }, 30, transaction);

        // Agregar info de cola al appointment para retornar al frontend
        appointment.dataValues.queueInfo = {
          queueEntryId: queueResult.entry.id,
          position: queueResult.position,
          estimatedWaitMinutes: queueResult.estimatedWaitMinutes,
          appointmentsAhead: queueResult.appointmentsAhead,
          scheduledTime: queueResult.scheduledTime
        };
      } catch (queueError) {
        console.error('Error creando entrada en cola:', queueError);
        // No fallar la cita si la cola falla, pero loguear el error
      }

      await transaction.commit();

      // Nueva solicitud: aviso al médico
      notificationService.nameOf(patientId).then((name) => notificationService.notify(doctorId, {
        type: 'appointment_requested', title: 'Nueva cita por confirmar',
        body: `${name} pidió cita para el ${notificationService.whenText(appointmentDate, appointmentTime)}`,
        url: `/medico/agenda?fecha=${String(appointmentDate).slice(0, 10)}`, tag: `cita-${appointment.id}`
      })).catch(() => {});

      return appointment;
    } catch (error) {
      await transaction.rollback();
      // El índice único uq_appointments_active_slot impide dos citas activas en el mismo cupo
      // aunque lleguen en el mismo instante (el chequeo previo no basta con peticiones simultáneas)
      if (error.name === 'SequelizeUniqueConstraintError' || error.parent?.code === '23505') {
        throw new Error('Este horario acaba de ser reservado por otro paciente. Por favor selecciona otro horario.');
      }
      throw error;
    }
  }

  /**
   * Crear consulta médica sin cita previa (Walk-in)
   * Atiende a paciente existente o crea uno nuevo en la misma transacción
   */
  async createWalkInAppointment(doctorUserId, data = {}) {
    const { patientId, newPatient, reasonForVisit } = data;

    await require('./subscriptionService').assertCanReceiveAppointments(doctorUserId, 'staff');

    const transaction = await db.sequelize.transaction();

    try {
      let targetUser = null;
      let targetPatientProfile = null;
      let linkedExisting = false;
      let newPatientCreated = false;

      // 1. Resolver el paciente (Body A o Body B)
      if (patientId) {
        targetUser = await User.findByPk(patientId, { transaction });
        if (!targetUser || targetUser.role !== 'patient') {
          const err = new Error('Paciente no encontrado');
          err.statusCode = 404;
          throw err;
        }
        // Por id solo se atiende a pacientes que ya tuvieron citas con este médico;
        // un paciente nuevo para el médico se identifica por cédula (Body B)
        const priorWithDoctor = await Appointment.count({
          where: { doctorId: doctorUserId, patientId: targetUser.id },
          transaction
        });
        if (priorWithDoctor === 0) {
          const err = new Error('Este paciente no está entre tus pacientes. Identifícalo como paciente nuevo con su cédula.');
          err.statusCode = 403;
          throw err;
        }
        targetPatientProfile = await PatientProfile.findOne({
          where: { userId: targetUser.id },
          transaction
        });
        linkedExisting = true;
      } else if (newPatient) {
        const {
          firstName,
          lastName,
          identificationType,
          identificationNumber,
          noIdentification,
          phone,
          dateOfBirth,
          gender,
          email
        } = newPatient;

        if (!firstName || !lastName || firstName.trim().length < 2 || firstName.trim().length > 60 || lastName.trim().length < 2 || lastName.trim().length > 60) {
          const err = new Error('El nombre y apellido son obligatorios (entre 2 y 60 caracteres)');
          err.statusCode = 400;
          throw err;
        }

        if (!phone) {
          const err = new Error('El teléfono es obligatorio');
          err.statusCode = 400;
          throw err;
        }

        const normalizedPhone = normalizePhoneVE(phone);

        let normalizedCedula = null;
        if (!noIdentification) {
          if (!identificationType || !identificationNumber) {
            const err = new Error('La cédula (tipo y número) es obligatoria salvo que se marque menor de edad');
            err.statusCode = 400;
            throw err;
          }
          normalizedCedula = normalizeCedula(identificationType, identificationNumber);
        }

        let cleanEmail = null;
        if (email && String(email).trim()) {
          cleanEmail = require('../utils/canonicalEmail').canonicalEmail(email);
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(cleanEmail)) {
            const err = new Error('El correo electrónico no es válido');
            err.statusCode = 400;
            throw err;
          }
        }

        // Búsqueda 1: por cédula si existe
        if (normalizedCedula) {
          targetPatientProfile = await PatientProfile.findOne({
            where: { identificationNumber: normalizedCedula },
            transaction
          });

          if (targetPatientProfile) {
            targetUser = await User.findByPk(targetPatientProfile.userId, { transaction });
            if (targetUser && targetUser.role === 'patient') {
              linkedExisting = true;
            } else {
              targetPatientProfile = null;
              targetUser = null;
            }
          }
        }

        // Búsqueda 2: por email si viene y no se encontró por cédula
        if (!targetUser && cleanEmail) {
          const existingByEmail = await User.findOne({
            where: { email: cleanEmail },
            transaction
          });

          if (existingByEmail) {
            if (existingByEmail.role === 'patient') {
              targetUser = existingByEmail;
              targetPatientProfile = await PatientProfile.findOne({
                where: { userId: targetUser.id },
                transaction
              });
              linkedExisting = true;
            } else {
              const err = new Error('Ese correo pertenece a otra cuenta');
              err.statusCode = 409;
              throw err;
            }
          }
        }

        // Creación: si no existía, crear User y PatientProfile
        if (!targetUser) {
          const userEmail = cleanEmail || `paciente.${uuidv4()}@sin-correo.citamed.ve`;
          const randomPassword = crypto.randomBytes(32).toString('hex');

          const userGender = gender === 'female' ? 'femenino' : gender === 'male' ? 'masculino' : gender === 'other' ? 'otro' : 'prefiero_no_decir';
          const profileGender = ['male', 'female', 'other', 'prefer_not_to_say'].includes(gender) ? gender : 'prefer_not_to_say';

          targetUser = await User.create({
            role: 'patient',
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            phone: normalizedPhone,
            email: userEmail,
            password: randomPassword,
            dateOfBirth: dateOfBirth || null,
            gender: userGender,
            isActive: true,
            accountClaimed: false
          }, { transaction });

          targetPatientProfile = await PatientProfile.create({
            userId: targetUser.id,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            identificationType: 'CI',
            identificationNumber: normalizedCedula || null,
            phoneNumber: normalizedPhone,
            dateOfBirth: dateOfBirth || null,
            gender: profileGender,
            profileStatus: 'active',
            consentForDataSharing: true
          }, { transaction });

          newPatientCreated = true;
          linkedExisting = false;
        }
      } else {
        const err = new Error('Debe especificar un patientId o los datos de newPatient');
        err.statusCode = 400;
        throw err;
      }

      // 2. Resolver datos del médico y consultorio
      const doctorProfile = await DoctorProfile.findOne({
        where: { userId: doctorUserId },
        transaction
      });

      if (!doctorProfile) {
        const err = new Error('Perfil del médico no encontrado');
        err.statusCode = 404;
        throw err;
      }

      let clinicId = null;
      let locationId = null;
      try {
        const assignment = await ClinicDoctor.findOne({
          where: { doctorId: doctorUserId, isActive: true },
          order: [['id', 'ASC']],
          transaction
        });
        if (assignment) {
          clinicId = assignment.clinicId;
          locationId = assignment.locationId;
        }
      } catch (clinicErr) {
        console.warn('⚠️ No se pudo obtener la clínica del médico para la consulta sin cita:', clinicErr.message);
      }

      // 3. Determinar tipo de cita (first_consultation vs follow_up)
      const pastAptCount = await Appointment.count({
        where: {
          doctorId: doctorUserId,
          patientId: targetUser.id,
          status: { [Op.notIn]: ['cancelled_patient', 'cancelled_doctor'] }
        },
        transaction
      });
      const appointmentType = pastAptCount > 0 ? 'follow_up' : 'first_consultation';

      // 4. Crear la cita en estado in_progress
      const appointmentDate = todayCaracas();
      const appointmentTime = nowTimeCaracas();
      const reason = (reasonForVisit && String(reasonForVisit).trim())
        ? String(reasonForVisit).trim().slice(0, 500)
        : 'Consulta sin cita';

      const appointment = await Appointment.create({
        patientId: targetUser.id,
        doctorId: doctorUserId,
        doctorProfileId: doctorProfile.id,
        specialtyId: doctorProfile.specialtyId || null,
        clinicId,
        locationId,
        appointmentDate,
        appointmentTime,
        duration: 30,
        appointmentType,
        reasonForVisit: reason,
        locationType: 'clinic',
        consultationFee: doctorProfile.consultationFee || 0,
        status: 'in_progress',
        isWalkIn: true,
        statusHistory: [{
          status: 'in_progress',
          timestamp: new Date(),
          reason: 'Consulta sin cita iniciada por el médico'
        }]
      }, { transaction });

      // DEF-42: la consulta sin cita en curso se ve en la sala como "En consulta" (DEC-04), sin número.
      // Al finalizar, completeAppointment cierra esta entrada.
      await WaitingQueue.create({
        appointmentId: appointment.id,
        doctorId: doctorUserId,
        patientId: targetUser.id,
        position: 1, // no se muestra: quien está en consulta no lleva número (queueOrder)
        originalPosition: 1,
        status: 'in_consultation',
        joinedQueueAt: new Date(),
        checkInTime: new Date(),
        consultationStart: new Date(),
        metadata: { walkIn: true }
      }, { transaction });

      await transaction.commit();
      this._refreshDoctorQueue(doctorUserId);

      // 5. Auditoría
      try {
        await auditService.log({
          userId: doctorUserId,
          action: 'appointment.walk_in_created',
          entityType: 'appointment',
          entityId: appointment.id,
          details: {
            linkedExisting,
            newPatientCreated,
            patientId: targetUser.id
          }
        });
      } catch (auditErr) {
        console.warn('⚠️ Error al registrar auditoría de walk-in:', auditErr.message);
      }

      return {
        appointment: {
          id: appointment.id,
          status: appointment.status,
          patientId: targetUser.id,
          appointmentDate: appointment.appointmentDate,
          appointmentTime: appointment.appointmentTime
        },
        patient: {
          id: targetUser.id,
          firstName: targetUser.firstName,
          lastName: targetUser.lastName
        },
        linkedExisting
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * Confirmar una cita
   */
  async confirmAppointment(appointmentId, confirmedBy = 'system', actor = null) {
    const appointment = await Appointment.findByPk(appointmentId);

    if (!appointment) {
      throw new Error('Cita no encontrada');
    }

    // DEF-35: solo el médico de la cita (o su asistente) o un admin
    if (actor) this._assertDoctorOwnership(appointment, actor);

    if (appointment.status !== 'pending') {
      throw new Error('Solo se pueden confirmar citas pendientes');
    }

    await appointment.addStatusHistory('confirmed', `Confirmada por ${confirmedBy}`, actorOf(actor, confirmedBy));

    // Aviso al paciente: campanita + push (no frena la confirmación si falla)
    notificationService.notifyLater(appointment.patientId, {
      type: 'appointment_confirmed',
      title: 'Tu cita está confirmada',
      body: `Cita del ${notificationService.whenText(appointment.appointmentDate, appointment.appointmentTime)} Ese día podrás entrar a la sala de espera.`,
      url: '/paciente/mis-citas',
      tag: `cita-${appointment.id}`
    });

    // DEF-40: la cita confirmada entra a la cuenta de la sala (DEC-21): avisar en vivo al médico y a la sala
    this._refreshDoctorQueue(appointment.doctorId);

    return appointment;
  }

  /**
   * Cierra la entrada de cola de una cita que ya no se atenderá (cancelada o reprogramada)
   * y recorre las posiciones de los que venían detrás. Acepta la transacción de quien la llama.
   */
  async _closeQueueEntry(appointment, transaction = null) {
    const opts = transaction ? { transaction } : {};
    const queueEntry = await WaitingQueue.findOne({ where: { appointmentId: appointment.id }, ...opts });
    if (!queueEntry) return null;

    const { doctorId, position } = queueEntry;
    queueEntry.status = 'cancelled';
    await queueEntry.save(opts);

    // Recalcular posiciones del día
    const today = todayCaracas();
    const entriesToShift = await WaitingQueue.findAll({
      where: {
        doctorId,
        position: { [Op.gt]: position },
        status: { [Op.in]: ['waiting', 'checked_in'] }
      },
      include: [{
        model: Appointment,
        as: 'appointment',
        where: { appointmentDate: today },
        required: true,
        attributes: ['id']
      }],
      ...opts
    });

    const shiftIds = entriesToShift.map(e => e.id);
    if (shiftIds.length > 0) {
      await WaitingQueue.update(
        { position: db.sequelize.literal('position - 1') },
        { where: { id: { [Op.in]: shiftIds } }, ...opts }
      );
    }
    return queueEntry;
  }

  /** DEF-44: recalcula promedio, reseñas y citas completadas del perfil; si falla no frena nada. */
  async _syncDoctorTotals(doctorUserId) {
    try {
      const profile = await DoctorProfile.findOne({ where: { userId: doctorUserId }, attributes: ['id'] });
      if (profile) {
        const reputation = require('./reputationService');
        await reputation.syncDoctorTotals(profile.id);
        await reputation.updateReputationLevel(profile.id); // el nivel solo cambiaba al recibir una reseña
      }
    } catch (e) { /* no bloquea la consulta */ }
  }

  /** Avisa al médico (sala en vivo) que su cola cambió; si falla no frena nada. */
  _refreshDoctorQueue(doctorId) {
    try {
      const wr = require('./waitingRoomService');
      wr._emitQueueUpdate(doctorId);
      wr._emitPublicQueue(doctorId);
    } catch (e) { /* el aviso en vivo es opcional */ }
  }

  /**
   * Cancelar una cita
   */
  async cancelAppointment(appointmentId, cancelledBy, reason, actor = null) {
    const found = await Appointment.findByPk(appointmentId);

    if (!found) {
      throw new Error('Cita no encontrada');
    }
    if (actor) this._assertParticipant(found, actor);
    // Sin actor es el enlace de WhatsApp: también es el paciente
    if (actor ? actor.role === 'patient' : cancelledBy === 'patient') this._assertNotPassed(found, 'cancelarla');

    // DEF-24: mismo bloqueo que iniciar consulta, para que cancelar e iniciar a la vez no se crucen
    const aptDate = String(found.appointmentDate || '').slice(0, 10);
    const t = await db.sequelize.transaction();
    let appointment;
    try {
      await db.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:k))', {
        replacements: { k: `consult-${found.doctorId}-${aptDate}` }, transaction: t
      });
      appointment = await Appointment.findByPk(appointmentId, { transaction: t });

      if (!appointment.canBeCancelled()) {
        const err = new Error(appointment.status === 'in_progress'
          ? 'La consulta ya comenzó; no se puede cancelar.'
          : 'Esta cita no puede ser cancelada');
        err.statusCode = 409;
        throw err;
      }

      const cancelStatus = cancelledBy === 'patient' ? 'cancelled_patient' : 'cancelled_doctor';

      appointment._statusNote = { reason: reason || null, by: actorOf(actor, cancelledBy) };
      appointment.status = cancelStatus;
      appointment.cancellationReason = reason;
      appointment.cancelledBy = cancelledBy;
      appointment.cancelledAt = new Date();

      await appointment.save({ transaction: t });
      await this._closeQueueEntry(appointment, t);
      await t.commit();
    } catch (e) {
      await t.rollback().catch(() => {});
      throw e;
    }

    // Aviso a la otra parte
    const when = notificationService.whenText(appointment.appointmentDate, appointment.appointmentTime);
    if (cancelledBy === 'patient') {
      notificationService.nameOf(appointment.patientId).then((name) => notificationService.notify(appointment.doctorId, {
        type: 'appointment_cancelled', title: 'Cita cancelada por el paciente',
        body: `${name} canceló su cita del ${when}`, url: `/medico/agenda?fecha=${String(appointment.appointmentDate).slice(0, 10)}&canceladas=1`, tag: `cita-${appointment.id}`
      })).catch(() => {});
    } else {
      notificationService.notifyLater(appointment.patientId, {
        type: 'appointment_cancelled', title: 'Tu cita fue cancelada',
        body: `El consultorio canceló tu cita del ${when}${reason ? ` Motivo: ${String(reason).slice(0, 120)}` : ''}`,
        url: '/paciente/mis-citas', tag: `cita-${appointment.id}`
      });
    }

    // La cita ya salió de la cola del día dentro de la transacción; sincronizar pantallas
    this._refreshDoctorQueue(appointment.doctorId);

    return appointment;
  }

  /**
   * Reprogramar una cita.
   * La mueve el paciente: queda por confirmar y se avisa al médico.
   * La mueve el consultorio (médico, asistente o admin): queda confirmada y se avisa al paciente.
   */
  async rescheduleAppointment(appointmentId, newDate, newTime, reason, actor = null) {
    const originalAppointment = await Appointment.findByPk(appointmentId);

    if (!originalAppointment) {
      throw new Error('Cita no encontrada');
    }

    if (actor) this._assertParticipant(originalAppointment, actor);
    if (actor?.role === 'patient') this._assertNotPassed(originalAppointment, 'reprogramarla');

    if (!originalAppointment.canBeRescheduled()) {
      throw new Error('Esta cita no puede ser reprogramada');
    }
    const byClinic = !!actor && actor.role !== 'patient';

    // Verificar disponibilidad del nuevo horario
    const availability = await this.getAvailableSlots(
      originalAppointment.doctorProfileId,
      newDate,
      { rescheduleId: originalAppointment.id }
    );

    if (!availability.available) {
      throw new Error(availability.reason || 'No hay horarios disponibles en esa fecha.');
    }

    const isSlotAvailable = availability.slots.some(
      slot => slot.start === newTime && slot.available
    );

    if (!isSlotAvailable) {
      throw new Error('El nuevo horario no esta disponible');
    }

    const patientDay = await Appointment.findAll({
      where: { patientId: originalAppointment.patientId, appointmentDate: newDate, status: { [Op.notIn]: INACTIVE_STATUSES } },
      attributes: ['id', 'appointmentTime', 'duration', 'status']
    });
    if (findPatientOverlap(patientDay, newTime, originalAppointment.duration, originalAppointment.id)) {
      throw new Error(byClinic ? 'El paciente ya tiene otra cita a esa hora. Elige otro horario.' : OVERLAP_MESSAGE);
    }

    // La nueva cita, la original reprogramada y su turno en la cola cambian juntos o no cambian (DEF-06)
    const transaction = await db.sequelize.transaction();
    let newAppointment;
    try {
      // Mismo bloqueo que iniciar consulta y cancelar: la asistente no mueve una cita que el médico está empezando
      await db.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:k))', {
        replacements: { k: `consult-${originalAppointment.doctorId}-${String(originalAppointment.appointmentDate).slice(0, 10)}` }, transaction
      });
      await originalAppointment.reload({ transaction });
      if (!originalAppointment.canBeRescheduled()) {
        const err = new Error('Esta cita cambió mientras la movías. Actualiza la agenda y revisa su estado.');
        err.statusCode = 409;
        throw err;
      }

      newAppointment = await Appointment.create({
        patientId: originalAppointment.patientId,
        doctorId: originalAppointment.doctorId,
        doctorProfileId: originalAppointment.doctorProfileId,
        specialtyId: originalAppointment.specialtyId,
        appointmentDate: newDate,
        appointmentTime: newTime,
        duration: originalAppointment.duration,
        appointmentType: originalAppointment.appointmentType,
        reasonForVisit: originalAppointment.reasonForVisit,
        symptoms: originalAppointment.symptoms,
        patientNotes: originalAppointment.patientNotes,
        locationType: originalAppointment.locationType,
        locationAddress: originalAppointment.locationAddress,
        // Mismo consultorio que la cita original (sin esto la nueva perdía la dirección, QA PAC-003)
        clinicId: originalAppointment.clinicId,
        locationId: originalAppointment.locationId,
        consultationFee: originalAppointment.consultationFee,
        status: byClinic ? 'confirmed' : 'pending',
        rescheduledFrom: originalAppointment.id
      }, { transaction });

      // Marcar original como reprogramada
      originalAppointment._statusNote = { reason: reason || 'Reprogramada', by: actorOf(actor) };
      originalAppointment.status = 'rescheduled';
      originalAppointment.rescheduledTo = newAppointment.id;
      originalAppointment.cancellationReason = reason || 'Reprogramada';
      await originalAppointment.save({ transaction });

      // La cita original sale de la cola del día
      await this._closeQueueEntry(originalAppointment, transaction);

      // La nueva toma su turno, igual que una cita recién agendada: sin esto no salía en la sala del médico
      await WaitingQueue.addToQueueByAppointmentTime({
        id: newAppointment.id,
        doctorId: newAppointment.doctorId,
        patientId: newAppointment.patientId,
        appointmentDate: newDate,
        appointmentTime: newTime,
        duration: newAppointment.duration,
        createdAt: newAppointment.createdAt
      }, 30, transaction);

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      if (error.name === 'SequelizeUniqueConstraintError' || error.parent?.code === '23505') {
        throw new Error('Este horario acaba de ser reservado por otro paciente. Por favor selecciona otro horario.');
      }
      throw error;
    }
    this._refreshDoctorQueue(originalAppointment.doctorId);

    if (byClinic) {
      notificationService.notifyLater(newAppointment.patientId, {
        type: 'appointment_moved', title: 'Tu cita cambió de horario',
        body: movedByClinicText(originalAppointment, newAppointment, reason),
        url: '/paciente/mis-citas', tag: `cita-${newAppointment.id}`
      });
      return newAppointment;
    }

    notificationService.nameOf(newAppointment.patientId).then((name) => notificationService.notify(newAppointment.doctorId, {
      type: 'appointment_rescheduled', title: 'Cita reprogramada por confirmar',
      body: `${name} pasó su cita al ${notificationService.whenText(newDate, newTime)} Confírmala en tu agenda.`,
      url: `/medico/agenda?fecha=${String(newDate).slice(0, 10)}`, tag: `cita-${newAppointment.id}`
    })).catch(() => {});

    return newAppointment;
  }

  /**
   * Obtener citas para un doctor (día, rango de semana o mes)
   */
  async getDoctorAppointments(doctorId, options = {}) {
    const { date, startDate, endDate, includeCancelled } = typeof options === 'string' ? { date: options } : options;

    let dateFilter;
    if (startDate && endDate) {
      dateFilter = { [Op.between]: [startDate, endDate] };
    } else if (date) {
      const dateStr = typeof date === 'string' ? date : todayCaracas(date);
      dateFilter = dateStr;
    } else {
      dateFilter = todayCaracas();
    }

    const whereClause = {
      doctorId,
      appointmentDate: dateFilter
    };

    if (includeCancelled !== 'true') {
      whereClause.status = {
        [Op.notIn]: ['cancelled_patient', 'cancelled_doctor', 'rescheduled']
      };
    }

    const appointments = await Appointment.findAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'patient',
          attributes: ['id', 'firstName', 'lastName', 'email', 'phone']
        },
        {
          model: Clinic,
          as: 'clinic',
          attributes: ['id', 'commercialName', 'legalName']
        },
        {
          model: ClinicLocation,
          as: 'clinicLocation',
          attributes: ['id', 'name', 'addressLine1', 'city', 'state']
        }
      ],
      order: [['appointmentDate', 'ASC'], ['appointmentTime', 'ASC']]
    });

    return appointments;
  }

  /**
   * Obtener citas del dia para un doctor (retrocompatible)
   */
  async getDoctorDayAppointments(doctorId, date = new Date()) {
    return this.getDoctorAppointments(doctorId, { date });
  }

  /**
   * Obtener proximas citas de un paciente
   */
  async getPatientUpcomingAppointments(patientId) {
    const today = todayCaracas();

    const appointments = await Appointment.findAll({
      where: {
        patientId,
        appointmentDate: { [Op.gte]: today },
        status: { [Op.in]: ['pending', 'confirmed', 'scheduled'] }
      },
      include: [
        {
          model: User,
          as: 'doctor',
          attributes: ['id', 'firstName', 'lastName', 'gender', 'email']
        },
        {
          model: DoctorProfile,
          as: 'doctorProfile',
          include: [{ model: Specialty, as: 'specialty' }]
        },
        {
          model: Clinic,
          as: 'clinic',
          attributes: ['id', 'commercialName', 'legalName']
        },
        {
          model: ClinicLocation,
          as: 'clinicLocation',
          attributes: ['id', 'name', 'addressLine1', 'city', 'state']
        }
      ],
      order: [['appointmentDate', 'ASC'], ['appointmentTime', 'ASC']]
    });

    // Obtener estado de cola para cada cita
    const appointmentsWithQueue = await Promise.all(
      appointments.map(async (apt) => {
        const queueEntry = await WaitingQueue.findOne({
          where: {
            appointmentId: apt.id,
            status: { [Op.notIn]: ['completed', 'cancelled', 'no_show'] }
          }
        });

        const aptJson = apt.toJSON();
        aptJson.queueStatus = queueEntry ? queueEntry.status : null;
        aptJson.queuePosition = queueEntry ? queueEntry.position : null;
        aptJson.queueEntryId = queueEntry ? queueEntry.id : null;
        return aptJson;
      })
    );

    return appointmentsWithQueue;
  }

  /**
   * Obtener todas las citas de un paciente (futuras, pasadas, canceladas, reprogramadas)
   */
  async getPatientAllAppointments(patientId) {
    const appointments = await Appointment.findAll({
      where: { patientId },
      include: [
        {
          model: User,
          as: 'doctor',
          attributes: ['id', 'firstName', 'lastName', 'gender']
        },
        {
          model: DoctorProfile,
          as: 'doctorProfile',
          include: [{ model: Specialty, as: 'specialty' }]
        },
        {
          model: Clinic,
          as: 'clinic',
          attributes: ['id', 'commercialName', 'legalName']
        },
        {
          model: ClinicLocation,
          as: 'clinicLocation',
          attributes: ['id', 'name', 'addressLine1', 'city', 'state']
        }
      ],
      order: [['appointmentDate', 'DESC'], ['appointmentTime', 'DESC']]
    });

    const appointmentsWithQueue = await Promise.all(
      appointments.map(async (apt) => {
        let queueEntry = null;
        if (!['completed', 'cancelled', 'cancelled_patient', 'cancelled_doctor', 'rescheduled', 'no_show'].includes(apt.status)) {
          queueEntry = await WaitingQueue.findOne({
            where: {
              appointmentId: apt.id,
              status: { [Op.notIn]: ['completed', 'cancelled', 'no_show'] }
            }
          });
        }

        const aptJson = apt.toJSON();
        aptJson.queueStatus = queueEntry ? queueEntry.status : null;
        aptJson.queuePosition = queueEntry ? queueEntry.position : null;
        aptJson.queueEntryId = queueEntry ? queueEntry.id : null;
        return aptJson;
      })
    );

    return appointmentsWithQueue;
  }

  /**
   * Obtener historial de citas de un paciente
   */
  async getPatientAppointmentHistory(patientId, page = 1, limit = 10) {
    const offset = (page - 1) * limit;

    const { count, rows } = await Appointment.findAndCountAll({
      where: { patientId },
      include: [
        {
          model: User,
          as: 'doctor',
          attributes: ['id', 'firstName', 'lastName', 'gender']
        },
        {
          model: DoctorProfile,
          as: 'doctorProfile',
          include: [{ model: Specialty, as: 'specialty' }]
        },
        {
          model: Clinic,
          as: 'clinic',
          attributes: ['id', 'commercialName', 'legalName']
        },
        {
          model: ClinicLocation,
          as: 'clinicLocation',
          attributes: ['id', 'name', 'addressLine1', 'city', 'state']
        }
      ],
      order: [['appointmentDate', 'DESC'], ['appointmentTime', 'DESC']],
      limit,
      offset
    });

    return {
      appointments: rows,
      total: count,
      page,
      totalPages: Math.ceil(count / limit)
    };
  }

  // Helpers privados
  _calculateEndTime(startTime, durationMinutes) {
    const [hours, minutes] = startTime.split(':').map(Number);
    const totalMinutes = hours * 60 + minutes + durationMinutes;
    const endHours = Math.floor(totalMinutes / 60);
    const endMinutes = totalMinutes % 60;
    return `${String(endHours).padStart(2, '0')}:${String(endMinutes).padStart(2, '0')}`;
  }

  async _generateSlotsFromOverride(doctorProfileId, date, override) {
    const slots = [];
    const startParts = override.startTime.split(':').map(Number);
    const endParts = override.endTime.split(':').map(Number);
    const slotDuration = override.slotDuration || 30;

    let currentHour = startParts[0];
    let currentMinute = startParts[1];

    // Obtener citas existentes
    const existingAppointments = await Appointment.findAll({
      where: {
        doctorProfileId,
        appointmentDate: date,
        status: { [Op.notIn]: ['cancelled_patient', 'cancelled_doctor', 'no_show'] }
      }
    });

    const bookedTimes = existingAppointments.map(a => a.appointmentTime);

    while (true) {
      const slotStart = `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`;

      currentMinute += slotDuration;
      if (currentMinute >= 60) {
        currentHour += Math.floor(currentMinute / 60);
        currentMinute = currentMinute % 60;
      }

      if (currentHour > endParts[0] || (currentHour === endParts[0] && currentMinute > endParts[1])) {
        break;
      }

      const slotEnd = `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`;
      const isBooked = bookedTimes.includes(slotStart);

      slots.push({
        start: slotStart,
        end: slotEnd,
        available: !isBooked,
        duration: slotDuration,
        date
      });
    }

    return {
      available: slots.some(s => s.available),
      slots,
      customHours: true,
      reason: override.reason
    };
  }

  /**
   * DEF-35: solo el paciente de la cita, su médico (o la asistente que actúa por él) o un admin
   * pueden cambiarla. Misma regla que para verla (GET /appointments/:id).
   */
  _assertParticipant(appointment, user) {
    if (!user) {
      const err = new Error('No autenticado');
      err.statusCode = 401;
      throw err;
    }
    if (user.role === 'admin') return true;
    if (user.role === 'doctor' && appointment.doctorId === user.id) return true;
    if (user.role === 'patient' && appointment.patientId === user.id) return true;
    const err = new Error('No tienes acceso a esta cita');
    err.statusCode = 403;
    throw err;
  }

  /** El paciente no cambia una cita cuya fecha y hora ya pasaron; el médico y la asistente sí. */
  _assertNotPassed(appointment, verb) {
    if (!hasPassed(appointment.appointmentDate, appointment.appointmentTime)) return;
    const err = new Error(`La fecha y hora de esta cita ya pasaron, así que no puedes ${verb}. Si lo necesitas, escribe al consultorio.`);
    err.statusCode = 409;
    throw err;
  }

  _assertDoctorOwnership(appointment, user) {
    if (!user) {
      const err = new Error('No autenticado');
      err.statusCode = 401;
      throw err;
    }
    if (user.role === 'admin') return true;
    if (user.role === 'doctor' && appointment.doctorId === user.id) return true;
    const err = new Error('No tienes permiso para gestionar esta cita');
    err.statusCode = 403;
    throw err;
  }

  /**
   * Iniciar consulta de una cita confirmada de hoy
   */
  /**
   * Regla de la sala (13/12): un paciente en consulta a la vez por médico.
   * Bloquea la jornada del médico mientras se decide (dos inicios simultáneos no pasan) y
   * rechaza si ya hay otra consulta abierta hoy. Ejecuta fn() dentro del bloqueo.
   */
  async _withSingleConsultation(doctorId, appointmentId, fn) {
    const today = todayCaracas();
    const t = await db.sequelize.transaction();
    try {
      await db.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:k))', {
        replacements: { k: `consult-${doctorId}-${today}` }, transaction: t
      });
      const busyApt = await Appointment.findOne({
        where: { doctorId, appointmentDate: today, status: 'in_progress', id: { [Op.ne]: appointmentId } },
        include: [{ model: User, as: 'patient', attributes: ['firstName', 'lastName'], required: false }],
        transaction: t
      });
      const busyQueue = busyApt ? null : await WaitingQueue.findOne({
        where: { doctorId, status: 'in_consultation', appointmentId: { [Op.ne]: appointmentId } },
        include: [{ model: Appointment, as: 'appointment', where: { appointmentDate: today }, required: true, attributes: ['id'] }],
        transaction: t
      });
      // DEF-24: una cita cancelada (o cerrada) no se puede iniciar. La cancelación toma el mismo
      // bloqueo, así que cancelar e iniciar a la vez no se cruzan.
      const target = await Appointment.findByPk(appointmentId, { attributes: ['id', 'status'], transaction: t });
      if (target && !['confirmed', 'in_progress'].includes(target.status)) {
        const err = new Error('Esta cita ya no está activa (fue cancelada o cerrada). No se puede iniciar.');
        err.statusCode = 409;
        err.code = 'APPOINTMENT_NOT_ACTIVE';
        throw err;
      }
      if (busyApt || busyQueue) {
        const who = busyApt?.patient ? `${busyApt.patient.firstName} ${busyApt.patient.lastName}` : 'otro paciente';
        const err = new Error(`Ya tienes en consulta a ${who}. Finaliza esa consulta antes de iniciar otra.`);
        err.statusCode = 409;
        err.code = 'CONSULTATION_IN_PROGRESS';
        throw err;
      }
      const result = await fn();
      await t.commit();
      return result;
    } catch (e) {
      await t.rollback().catch(() => {});
      throw e;
    }
  }

  async startConsultation(appointmentId, user, { arrived = false } = {}) {
    const appointment = await Appointment.findByPk(appointmentId);

    if (!appointment) {
      const err = new Error('Cita no encontrada');
      err.statusCode = 404;
      throw err;
    }

    this._assertDoctorOwnership(appointment, user);

    // Idempotente: si ya está en progreso, responder sin error
    if (appointment.status === 'in_progress') {
      return appointment;
    }

    if (appointment.status !== 'confirmed') {
      const err = new Error('Solo se pueden iniciar consultas confirmadas');
      err.statusCode = 400;
      throw err;
    }

    const today = todayCaracas();
    const aptDate = String(appointment.appointmentDate).split('T')[0];
    if (aptDate !== today) {
      const err = new Error('Solo se pueden iniciar consultas programadas para el día de hoy');
      err.statusCode = 400;
      throw err;
    }

    return this._withSingleConsultation(appointment.doctorId, appointment.id, () => this._doStartConsultation(appointment, user, arrived));
  }

  async _doStartConsultation(appointment, user, arrived = false) {
    // Si tiene turno en la cola de sala de espera, reutilizar waitingRoomService
    const queueEntry = await WaitingQueue.findOne({
      where: { appointmentId: appointment.id }
    });

    if (queueEntry && ['scheduled', 'waiting', 'en_route', 'checked_in', 'called'].includes(queueEntry.status)) {
      const waitingRoomService = require('./waitingRoomService');
      await waitingRoomService.startConsultation(queueEntry.id, user, { arrived });
      await appointment.reload();
      return appointment;
    }

    appointment.status = 'in_progress';
    await appointment.addStatusHistory('in_progress', 'Consulta iniciada por el médico', actorOf(user));
    await appointment.save();
    return appointment;
  }

  /**
   * Guardar borrador de nota clínica
   */
  async saveClinicalNote(appointmentId, user, { soapNote, vitalSigns, physicalExam, doctorNotes } = {}) {
    const appointment = await Appointment.findByPk(appointmentId);

    if (!appointment) {
      const err = new Error('Cita no encontrada');
      err.statusCode = 404;
      throw err;
    }

    this._assertDoctorOwnership(appointment, user);

    if (appointment.status === 'completed') {
      const err = new Error('La consulta ya fue cerrada y no se puede modificar');
      err.statusCode = 409;
      throw err;
    }

    if (!['confirmed', 'in_progress'].includes(appointment.status)) {
      const err = new Error('Solo se puede guardar nota clínica en citas confirmadas o en curso');
      err.statusCode = 400;
      throw err;
    }

    const validated = validateClinicalNoteData({ soapNote, vitalSigns, physicalExam, doctorNotes });
    if (validated.soapNote !== undefined) appointment.soapNote = validated.soapNote;
    if (validated.vitalSigns !== undefined) appointment.vitalSigns = validated.vitalSigns;
    if (validated.physicalExam !== undefined) appointment.physicalExam = validated.physicalExam;
    if (validated.doctorNotes !== undefined) appointment.doctorNotes = validated.doctorNotes;
    appointment.clinicalNoteSavedAt = new Date();

    await appointment.save();
    return appointment;
  }

  /**
   * Completar una cita con notas, diagnóstico y datos clínicos
   */
  async completeAppointment(appointmentId, user, { doctorNotes, diagnosis, treatment, actualDuration, soapNote, vitalSigns, physicalExam } = {}) {
    const appointment = await Appointment.findByPk(appointmentId);

    if (!appointment) {
      const err = new Error('Cita no encontrada');
      err.statusCode = 404;
      throw err;
    }

    this._assertDoctorOwnership(appointment, user);

    if (!['confirmed', 'in_progress'].includes(appointment.status)) {
      const err = new Error('Solo se pueden completar citas confirmadas o en curso');
      err.statusCode = 400;
      throw err;
    }

    // Sin iniciar, no se puede finalizar una cita de un día que todavía no llega
    const aptDate = String(appointment.appointmentDate || '').slice(0, 10);
    if (appointment.status === 'confirmed' && aptDate && aptDate > todayCaracas()) {
      const err = new Error('Esta cita es de un día que todavía no llega. Podrás finalizarla el día de la cita.');
      err.statusCode = 400;
      err.code = 'APPOINTMENT_NOT_TODAY';
      throw err;
    }

    // Validar datos clínicos si vienen
    const validated = validateClinicalNoteData({ soapNote, vitalSigns, physicalExam, doctorNotes });
    if (validated.soapNote) appointment.soapNote = validated.soapNote;
    if (validated.vitalSigns) appointment.vitalSigns = validated.vitalSigns;
    if (validated.physicalExam) appointment.physicalExam = validated.physicalExam;
    if (validated.doctorNotes !== undefined) appointment.doctorNotes = validated.doctorNotes;

    // Diagnóstico: si no viene diagnosis, usar soapNote.assessment
    let finalDiagnosis = diagnosis && typeof diagnosis === 'string' && diagnosis.trim() ? diagnosis.trim() : null;
    if (!finalDiagnosis && appointment.soapNote?.assessment) {
      finalDiagnosis = appointment.soapNote.assessment;
    }
    if (finalDiagnosis) appointment.diagnosis = finalDiagnosis;

    // Tratamiento: si no viene treatment y viene soapNote.plan, guarda el plan también en treatment
    let finalTreatment = treatment && typeof treatment === 'string' && treatment.trim() ? treatment.trim() : null;
    if (!finalTreatment && appointment.soapNote?.plan) {
      finalTreatment = appointment.soapNote.plan;
    }
    if (finalTreatment) appointment.treatment = finalTreatment;

    appointment.clinicalNoteSavedAt = new Date();
    appointment.status = 'completed';
    appointment.checkOutTime = new Date();
    if (actualDuration) appointment.actualDuration = actualDuration;

    await appointment.addStatusHistory('completed', 'Consulta finalizada por el médico', actorOf(user));
    await appointment.save();

    // Sincronizar entrada en cola si existe
    const queueEntry = await WaitingQueue.findOne({
      where: { appointmentId }
    });

    if (queueEntry && queueEntry.status !== 'completed') {
      const duration = queueEntry.consultationStart
        ? Math.round((new Date() - new Date(queueEntry.consultationStart)) / 60000)
        : (appointment.actualDuration || 20);

      queueEntry.status = 'completed';
      queueEntry.consultationEnd = new Date();
      queueEntry.consultationDurationMinutes = duration;
      await queueEntry.save();

      if (!appointment.actualDuration) {
        appointment.actualDuration = duration;
        await appointment.save();
      }

      // Recalcular posiciones del día
      const today = todayCaracas();
      const entriesToShift = await WaitingQueue.findAll({
        where: {
          doctorId: queueEntry.doctorId,
          position: { [Op.gt]: queueEntry.position },
          status: { [Op.in]: ['waiting', 'checked_in'] }
        },
        include: [{
          model: Appointment,
          as: 'appointment',
          where: { appointmentDate: today },
          required: true,
          attributes: ['id']
        }]
      });

      const shiftIds = entriesToShift.map(e => e.id);
      if (shiftIds.length > 0) {
        await WaitingQueue.update(
          { position: db.sequelize.literal('position - 1') },
          { where: { id: { [Op.in]: shiftIds } } }
        );
      }
    }

    // DEF-43: avisar en vivo a la sala del médico y a la pública que la consulta salió de la sala
    this._refreshDoctorQueue(appointment.doctorId);
    // DEF-44: el perfil público muestra las citas completadas guardadas en el perfil
    if (appointment.status === 'completed') this._syncDoctorTotals(appointment.doctorId);

    return appointment;
  }

  /**
   * Marcar cita como no asistió (no-show)
   */
  async markAppointmentNoShow(appointmentId, user) {
    const appointment = await Appointment.findByPk(appointmentId);

    if (!appointment) {
      const err = new Error('Cita no encontrada');
      err.statusCode = 404;
      throw err;
    }

    this._assertDoctorOwnership(appointment, user);

    if (appointment.status !== 'confirmed') {
      const err = new Error('Solo se puede marcar inasistencia en citas confirmadas');
      err.statusCode = 400;
      throw err;
    }

    // DEC-22: 10 min después de lo último entre la hora de la cita y el llamado
    const rules = require('../utils/roomRules');
    const { nowMinutesCaracas } = require('../utils/dateCaracas');
    const noShowDate = String(appointment.appointmentDate || '').slice(0, 10);
    const todayYmd = todayCaracas();
    if (noShowDate > todayYmd) {
      throw rules.ruleError('NO_SHOW_TOO_EARLY', 'Esta cita es de un día que todavía no llega.');
    }
    if (noShowDate === todayYmd) {
      const called = await WaitingQueue.findOne({ where: { appointmentId }, attributes: ['id', 'status', 'calledTime'] });
      const calledAt = called?.status === 'called' && called.calledTime ? nowMinutesCaracas(called.calledTime) : null;
      const from = rules.noShowFrom(appointment.appointmentTime, calledAt);
      if (from !== null && nowMinutesCaracas() < from) {
        throw rules.ruleError('NO_SHOW_TOO_EARLY', `Podrás marcar «No asistió» desde las ${rules.label(from)}.`);
      }
    }

    appointment.status = 'no_show';
    await appointment.addStatusHistory('no_show', 'Paciente no asistió', actorOf(user));
    await appointment.save();

    // Sincronizar cola si existe
    const queueEntry = await WaitingQueue.findOne({
      where: { appointmentId }
    });

    if (queueEntry && queueEntry.status !== 'no_show') {
      const { doctorId, position } = queueEntry;
      queueEntry.status = 'no_show';
      await queueEntry.save();

      // Recalcular posiciones del día
      const today = todayCaracas();
      const entriesToShift = await WaitingQueue.findAll({
        where: {
          doctorId,
          position: { [Op.gt]: position },
          status: { [Op.in]: ['waiting', 'checked_in'] }
        },
        include: [{
          model: Appointment,
          as: 'appointment',
          where: { appointmentDate: today },
          required: true,
          attributes: ['id']
        }]
      });

      const shiftIds = entriesToShift.map(e => e.id);
      if (shiftIds.length > 0) {
        await WaitingQueue.update(
          { position: db.sequelize.literal('position - 1') },
          { where: { id: { [Op.in]: shiftIds } } }
        );
      }
    }

    // DEF-43: avisar en vivo a la sala del médico y a la pública que la consulta salió de la sala
    this._refreshDoctorQueue(appointment.doctorId);
    // DEF-44: el perfil público muestra las citas completadas guardadas en el perfil
    if (appointment.status === 'completed') this._syncDoctorTotals(appointment.doctorId);

    return appointment;
  }

  /**
   * Actualizar notas y diagnóstico de una cita
   */
  async updateAppointmentNotes(appointmentId, user, { doctorNotes, diagnosis } = {}) {
    const appointment = await Appointment.findByPk(appointmentId);

    if (!appointment) {
      const err = new Error('Cita no encontrada');
      err.statusCode = 404;
      throw err;
    }

    this._assertDoctorOwnership(appointment, user);

    if (doctorNotes !== undefined) appointment.doctorNotes = doctorNotes;
    if (diagnosis !== undefined) appointment.diagnosis = diagnosis;
    await appointment.save();

    return appointment;
  }

  /**
   * Obtiene el expediente mínimo del paciente:
   * Solo las citas 'completed' con el médico solicitante (o todas si es admin).
   * Si el médico nunca ha tenido una cita con ese paciente, retorna 403.
   * Incluye alergias y edad del paciente.
   */
  async getPatientHistory(patientId, user) {
    const pId = parseInt(patientId, 10);

    // 1. Validar relación previa con el paciente si el rol es doctor
    if (user.role !== 'admin') {
      const hasRelationship = await Appointment.findOne({
        where: {
          patientId: pId,
          doctorId: user.id
        }
      });

      if (!hasRelationship) {
        const err = new Error('No autorizado para ver el historial de este paciente: no tiene citas registradas con usted');
        err.statusCode = 403;
        throw err;
      }
    }

    // 2. Buscar últimas 10 consultas completadas con este médico
    const whereApts = {
      patientId: pId,
      status: 'completed'
    };
    if (user.role !== 'admin') {
      whereApts.doctorId = user.id;
    }

    const pastAppointments = await Appointment.findAll({
      where: whereApts,
      order: [
        ['appointmentDate', 'DESC'],
        ['appointmentTime', 'DESC']
      ],
      limit: 10,
      include: [
        {
          model: db.Prescription,
          as: 'prescriptions',
          attributes: ['id', 'verificationCode', 'items', 'indications', 'status', 'createdAt']
        }
      ]
    });

    // 3. Buscar perfil del paciente y alergias
    const patientProfile = await db.PatientProfile.findOne({
      where: { userId: pId },
      include: [
        {
          model: db.PatientAllergy,
          as: 'patientAllergies'
        }
      ]
    });

    // 4. Calcular edad si hay fecha de nacimiento
    let age = null;
    if (patientProfile?.dateOfBirth) {
      const birth = new Date(patientProfile.dateOfBirth);
      const today = new Date();
      age = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
        age--;
      }
      if (age < 0) age = 0;
    }

    const allergies = (patientProfile?.patientAllergies || []).map((a) => ({
      id: a.id,
      allergen: a.allergen,
      allergyType: a.allergyType,
      severity: a.severity,
      reaction: a.reaction
    }));

    const history = pastAppointments.map((apt) => ({
      id: apt.id,
      appointmentDate: apt.appointmentDate,
      appointmentTime: apt.appointmentTime,
      reasonForVisit: apt.reasonForVisit,
      doctorNotes: apt.doctorNotes,
      diagnosis: apt.diagnosis,
      prescriptions: (apt.prescriptions || []).map((p) => ({
        id: p.id,
        verificationCode: p.verificationCode,
        shareKey: createShareKey(p.verificationCode),
        status: p.status,
        createdAt: p.createdAt,
        items: p.items,
        indications: p.indications,
        downloadUrl: `/api/prescriptions/${p.id}/pdf`
      }))
    }));

    return {
      patientId: pId,
      age,
      allergies,
      history
    };
  }
}

module.exports = new AppointmentService();
