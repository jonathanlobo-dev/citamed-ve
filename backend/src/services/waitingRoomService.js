/**
 * WaitingRoomService - CITAMED.VE
 * M03 - Sala de Espera Virtual
 *
 * LA JOYA DE LA CORONA
 * Servicio que gestiona la cola en tiempo real
 */

const { Op } = require('sequelize');
const db = require('../models');
const { getIO } = require('../config/socket');
const { WAITING_ROOM_EVENTS } = require('../socket/events');
const { todayCaracas, nowMinutesCaracas } = require('../utils/dateCaracas');
const { sortByRoomRule, waitingOrder } = require('../utils/queueOrder');
const appointmentService = require('./appointmentService');
const notificationService = require('./notificationService');
const { actorOf } = require('../utils/statusHistory');

const { WaitingQueue, Appointment, User, DoctorProfile, DoctorAvailability } = db;
const { dayOfWeekOf, pickSlotMinutes } = require('../utils/consultationTime');
const doctorPresence = require('../utils/doctorPresence');
const auditService = require('./auditService');
const rules = require('../utils/roomRules');

class WaitingRoomService {
  constructor() {
    // Tiempo promedio de consulta por defecto (minutos)
    this.defaultConsultationTime = 20;
  }

  /**
   * Minutos que se asumen por consulta mientras no haya historial del día: la duración de cita
   * que el médico configuró en su horario, no un 20 fijo (DEF-16).
   */
  async _configuredConsultationMinutes(doctorId, date) {
    try {
      const profile = await DoctorProfile.findOne({ where: { userId: doctorId }, attributes: ['id'] });
      if (!profile) return this.defaultConsultationTime;
      const rows = await DoctorAvailability.findAll({
        where: { doctorProfileId: profile.id, isActive: true },
        attributes: ['dayOfWeek', 'slotDuration', 'isActive']
      });
      const ymd = typeof date === 'string' ? date : todayCaracas(date || undefined);
      return pickSlotMinutes(rows, dayOfWeekOf(ymd), this.defaultConsultationTime);
    } catch (e) {
      return this.defaultConsultationTime;
    }
  }

  /** Regla de apertura de hoy según el horario del médico (DEC-22). */
  async _openRule(doctorId) {
    const profile = await DoctorProfile.findOne({ where: { userId: doctorId }, attributes: ['id'] });
    const rows = profile ? await DoctorAvailability.findAll({
      where: { doctorProfileId: profile.id, isActive: true },
      attributes: ['dayOfWeek', 'startTime', 'endTime', 'isActive']
    }) : [];
    return rules.openRule(rows, dayOfWeekOf(todayCaracas()), nowMinutesCaracas());
  }

  /** Estado de la sala para el médico, su asistente y sus pacientes. Nunca lanza. */
  async getRoomState(doctorId) {
    try {
      const rule = await this._openRule(doctorId);
      const canOpen = rule.ok || doctorPresence.openedToday(doctorId);
      return {
        status: doctorPresence.presenceOf(doctorId), canCall: doctorPresence.canCall(doctorId),
        canOpen, opensAt: rule.opensAt, message: canOpen ? null : rule.message
      };
    } catch (e) {
      return { status: doctorPresence.presenceOf(doctorId), canCall: doctorPresence.canCall(doctorId), canOpen: true, opensAt: null, message: null };
    }
  }

  /**
   * Abrir la sala ("Atendiendo"). Fuera del horario solo con outsideHours: queda registrado y se
   * avisa a los pacientes de hoy. resume = el navegador se reconecta a una sala que ya abrió hoy.
   */
  async openRoom(user, { outsideHours = false, resume = false } = {}) {
    if (!user || user.role !== 'doctor') {
      const err = new Error('Solo el médico puede abrir su sala');
      err.statusCode = 403;
      throw err;
    }
    const doctorId = user.id;
    const alreadyOpened = doctorPresence.openedToday(doctorId);
    const rule = await this._openRule(doctorId);
    if (!rule.ok && !alreadyOpened && !outsideHours) {
      throw rules.ruleError('OUTSIDE_HOURS', rule.message, { opensAt: rule.opensAt });
    }
    doctorPresence.setOnline(doctorId);
    if (!rule.ok && !alreadyOpened) {
      auditService.log({
        userId: doctorId, action: 'ROOM_OPENED_OUTSIDE_HOURS', resource: 'waiting_room', resourceId: doctorId,
        metadata: { reason: rule.message, resume: Boolean(resume) }
      }).catch(() => {});
      if (!resume) this._notifyOpenedOutsideHours(doctorId).catch(() => {});
    }
    return this.getRoomState(doctorId);
  }

  async _notifyOpenedOutsideHours(doctorId) {
    const queue = waitingOrder(await WaitingQueue.getActiveQueue(doctorId, true, todayCaracas()));
    queue.filter((e) => rules.NOT_ARRIVED.includes(e.status)).forEach((e) => {
      notificationService.notifyLater(e.patientId, {
        type: 'room_opened', title: 'Tu médico ya abrió su sala',
        body: `Hoy abrió fuera de su horario habitual. Tu cita sigue a las ${rules.label(rules.toMinutes(e.appointment.appointmentTime))}.`,
        url: `/sala-espera/${e.appointmentId}`, tag: 'sala-abierta'
      });
    });
  }

  /** Estadísticas del día con la duración configurada como valor inicial. */
  async _dayStats(doctorId, date) {
    const fallback = await this._configuredConsultationMinutes(doctorId, date);
    return WaitingQueue.getDayStats(doctorId, date, fallback);
  }

  /**
   * Helper privado para control de pertenencia (A4)
   */
  _assertAccess(entry, user, allowedRoles = []) {
    if (!user) {
      const err = new Error('No autenticado');
      err.statusCode = 401;
      throw err;
    }
    if (user.role === 'admin') return true;

    if (allowedRoles.includes('patient') && user.role === 'patient') {
      const patientId = entry.patientId || (entry.patient && entry.patient.id);
      if (patientId && patientId === user.id) return true;
    }

    if (allowedRoles.includes('doctor') && user.role === 'doctor') {
      const doctorId = entry.doctorId || (entry.doctor && entry.doctor.id);
      if (doctorId && doctorId === user.id) return true;
    }

    const err = new Error('No tienes permiso para acceder a este recurso');
    err.statusCode = 403;
    throw err;
  }

  /**
   * Check-in de paciente - Activar entrada en cola existente o crear nueva
   * Solo el paciente dueño de la cita puede hacer check-in.
   * La cita debe ser de hoy (Venezuela) y estar confirmed.
   */
  async checkIn(appointmentId, user = null) {
    const appointment = await Appointment.findByPk(appointmentId, {
      include: [
        { model: User, as: 'patient' },
        { model: User, as: 'doctor' },
        { model: DoctorProfile, as: 'doctorProfile' }
      ]
    });

    if (!appointment) {
      const err = new Error('Cita no encontrada');
      err.statusCode = 404;
      throw err;
    }

    // A4: Validar pertenencia del paciente
    if (user) {
      this._assertAccess(appointment, user, ['patient']);
    }

    // A3 & D5: Verificar que es el día correcto en hora de Caracas
    const today = todayCaracas();
    const appointmentDateStr = typeof appointment.appointmentDate === 'string'
      ? appointment.appointmentDate.slice(0, 10)
      : todayCaracas(new Date(appointment.appointmentDate));

    if (appointmentDateStr !== today) {
      const err = new Error('Solo puedes hacer check-in el día de tu cita');
      err.statusCode = 400;
      throw err;
    }

    // A3 & D6: Verificar estado de la cita (exactamente confirmed)
    if (appointment.status === 'pending') {
      const err = new Error('Tu cita aún no ha sido confirmada por el médico');
      err.statusCode = 400;
      throw err;
    }

    if (appointment.status !== 'confirmed') {
      const err = new Error('Esta cita no puede hacer check-in');
      err.statusCode = 400;
      throw err;
    }

    // Buscar entrada existente en cola (creada al agendar)
    let queueEntry = await WaitingQueue.findOne({
      where: { appointmentId }
    });

    if (queueEntry) {
      // La cita ya tiene entrada en cola - activarla si está en 'scheduled'
      if (queueEntry.status === 'scheduled') {
        queueEntry.status = 'waiting';
        queueEntry.joinedQueueAt = new Date();
        await queueEntry.save();
      } else if (queueEntry.status === 'cancelled') {
        // DEF-30 / DEC-07: salió de la sala con "Salir de la sala" y su cita sigue activa.
        // Puede volver el mismo día; entra al final de la cola.
        const last = await WaitingQueue.max('position', {
          where: { doctorId: appointment.doctorId, id: { [Op.ne]: queueEntry.id } },
          include: [{ model: Appointment, as: 'appointment', where: { appointmentDate: today }, required: true, attributes: [] }]
        });
        queueEntry.status = 'waiting';
        queueEntry.position = (Number(last) || 0) + 1;
        queueEntry.joinedQueueAt = new Date();
        queueEntry.calledTime = null;
        // Quien vuelve va al final de su grupo (DEC-04 / DEF-31)
        queueEntry.metadata = { ...(queueEntry.metadata || {}), rejoinedAt: new Date().toISOString() };
        await queueEntry.save();
      } else if (['called', 'in_consultation', 'completed', 'no_show'].includes(queueEntry.status)) {
        const msg = {
          called: 'El médico ya te llamó. Dirígete al consultorio.',
          in_consultation: 'Ya estás en consulta.',
          completed: 'Tu consulta de hoy ya terminó.',
          no_show: 'El consultorio marcó que no asististe hoy. Si ya llegaste, avísale en recepción.'
        }[queueEntry.status];
        const err = new Error(msg);
        err.statusCode = 409;
        err.code = 'QUEUE_ENTRY_CLOSED';
        throw err;
      } else if (['waiting', 'en_route', 'checked_in'].includes(queueEntry.status)) {
        // Ya está activa en la cola
        return {
          queueEntry,
          position: queueEntry.position,
          estimatedWaitMinutes: queueEntry.estimatedWaitMinutes,
          alreadyActive: true,
          appointment: {
            id: appointment.id,
            time: appointment.appointmentTime,
            doctor: {
              name: `${appointment.doctor.firstName} ${appointment.doctor.lastName}`
            }
          }
        };
      }
    } else {
      // No tiene entrada en cola (cita legacy) - crear una nueva
      const stats = await this._dayStats(appointment.doctorId, today);
      const avgTime = stats.avgConsultationTime || this.defaultConsultationTime;

      queueEntry = await WaitingQueue.addToQueue(
        appointmentId,
        appointment.doctorId,
        appointment.patientId,
        avgTime
      );
    }

    // No cambiar estado de la cita, solo registrar hora de check-in
    appointment.checkInTime = new Date();
    await appointment.save();

    // Recalcular tiempos con base en el progreso real del día
    await this._recalculateDynamicTimes(appointment.doctorId);

    // Notificar via WebSocket
    this._emitQueueUpdate(appointment.doctorId);
    this._emitPublicQueue(appointment.doctorId);

    return {
      queueEntry,
      position: queueEntry.position,
      estimatedWaitMinutes: queueEntry.estimatedWaitMinutes,
      appointment: {
        id: appointment.id,
        time: appointment.appointmentTime,
        doctor: {
          name: `${appointment.doctor.firstName} ${appointment.doctor.lastName}`
        }
      }
    };
  }

  /**
   * Marcar paciente como "en camino" (detectado por GPS)
   */
  async markEnRoute(queueEntryId, user = null) {
    const entry = await WaitingQueue.findByPk(queueEntryId);

    if (!entry) {
      const err = new Error('Entrada de cola no encontrada');
      err.statusCode = 404;
      throw err;
    }

    if (user) {
      this._assertAccess(entry, user, ['patient']);
    }

    if (entry.status !== 'waiting') {
      return entry; // Ya está en otro estado, no cambiar
    }

    entry.status = 'en_route';
    await entry.save();

    // Notificar al doctor y cola pública
    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);

    return entry;
  }

  /**
   * Confirmar llegada física (FASE 3 - cuando el paciente llega al consultorio)
   */
  async confirmArrival(queueEntryId, user = null) {
    const entry = await WaitingQueue.findByPk(queueEntryId);

    if (!entry) {
      const err = new Error('Entrada de cola no encontrada');
      err.statusCode = 404;
      throw err;
    }

    if (user) {
      this._assertAccess(entry, user, ['patient', 'doctor']);
    }

    // El médico o la asistente también marcan "Llegó" a quien tiene cita pero no entró a la
    // cola desde su teléfono (llega al consultorio sin abrir la app). QA vio un 400 en ese caso.
    // El paciente también avisa desde su teléfono: "Ya estoy en el consultorio" (aunque aún no haya
    // entrado a la cola) o "Ya voy" cuando el médico ya lo llamó (QA Nacho 05/12: no tenía cómo avisar).
    const allowed = ['scheduled', 'waiting', 'en_route', 'called'];
    if (!allowed.includes(entry.status)) {
      const err = new Error('El paciente debe estar en cola, en camino o llamado');
      err.statusCode = 400;
      throw err;
    }

    // Si ya lo llamaron no se le quita el llamado: solo queda registrada la hora en que avisó
    if (entry.status !== 'called') entry.status = 'checked_in';
    entry.checkInTime = new Date();
    await entry.save();

    // Aviso al médico solo cuando el que avisa es el paciente (si lo marca el consultorio, ya lo sabe)
    if (!user || user.role === 'patient') {
      notificationService.nameOf(entry.patientId).then((name) => notificationService.notify(entry.doctorId, {
        type: 'patient_arrived', title: 'Paciente en el consultorio',
        body: `${name} avisó que ya llegó.`, url: '/medico/sala-espera', tag: `llegada-${entry.id}`
      })).catch(() => {});
    }

    // Notificar al doctor y sala pública
    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);

    return entry;
  }

  /**
   * @deprecated Use confirmArrival instead
   */
  async physicalCheckIn(queueEntryId, user = null) {
    return this.confirmArrival(queueEntryId, user);
  }

  /**
   * Obtener cola actual del doctor (A2: solo citas de hoy)
   */
  async getDoctorQueue(doctorId, user = null) {
    if (user && user.role !== 'admin' && (user.role !== 'doctor' || user.id !== parseInt(doctorId, 10))) {
      const err = new Error('No tienes permiso para ver esta cola médica');
      err.statusCode = 403;
      throw err;
    }

    const today = todayCaracas();
    const queue = sortByRoomRule(await WaitingQueue.getActiveQueue(doctorId, true, today));
    const stats = await this._dayStats(doctorId, today);

    // Formatear para frontend. El turno sale del orden de la sala (DEF-22), no del número guardado
    // Turno = lugar entre los que esperan (quien está en consulta no cuenta: va con 0), igual que
    // "personas delante" del paciente y sus sillas
    const inConsult = queue.filter((e) => e.status === 'in_consultation').length;
    const formattedQueue = queue.map((entry, index) => ({
      id: entry.id,
      appointmentId: entry.appointmentId || entry.appointment?.id,
      patientId: entry.patientId || entry.patient?.id,
      position: entry.status === 'in_consultation' ? 0 : index + 1 - inConsult,
      status: entry.status,
      patient: {
        id: entry.patient.id,
        name: `${entry.patient.firstName} ${entry.patient.lastName}`,
        initials: `${entry.patient.firstName[0]}${entry.patient.lastName[0]}`,
        phone: entry.patient.phone || ''
      },
      appointmentTime: entry.appointment.appointmentTime,
      estimatedWaitMinutes: index * (stats.avgConsultationTime || this.defaultConsultationTime),
      joinedAt: entry.joinedQueueAt,
      calledAt: entry.calledTime || null,
      startedAt: entry.consultationStart || null,
      isCheckedIn: entry.status === 'checked_in' || Boolean(entry.status === 'called' && entry.checkInTime),
      isRemote: rules.isRemote(entry.appointment),
      earlyOffer: rules.earlyStatus(entry),
      checkInTime: entry.checkInTime || null,
      notifications: {
        fiveSent: entry.notification5Sent,
        twoSent: entry.notification2Sent,
        nextSent: entry.notificationNextSent,
        turnSent: entry.notificationTurnSent
      }
    }));

    return {
      queue: formattedQueue,
      room: await this.getRoomState(doctorId),
      stats: {
        totalWaiting: queue.filter(e => ['waiting', 'checked_in'].includes(e.status)).length,
        inConsultation: queue.filter(e => e.status === 'in_consultation').length,
        completedToday: stats.completedConsultations,
        avgWaitTime: stats.avgWaitTime,
        avgConsultationTime: stats.avgConsultationTime
      }
    };
  }

  /**
   * Obtener posición del paciente (A4: solo el paciente dueño o médico)
   */
  async getPatientPosition(appointmentId, user = null) {
    const appointment = await Appointment.findByPk(appointmentId);
    if (!appointment) {
      const err = new Error('Cita no encontrada');
      err.statusCode = 404;
      throw err;
    }

    if (user && user.role !== 'admin' && appointment.patientId !== user.id && appointment.doctorId !== user.id) {
      const err = new Error('No tienes permiso para consultar esta posición');
      err.statusCode = 403;
      throw err;
    }

    const positionInfo = await WaitingQueue.getPatientPosition(appointmentId);

    if (!positionInfo) {
      // DEF-41: cita pendiente de hoy sin turno en la cola (por ejemplo, la que deja una reprogramación):
      // vista previa con el lugar que tendría si la confirman (DEC-21). No se crea nada en la cola.
      const today = todayCaracas();
      if (appointment.status === 'pending' && String(appointment.appointmentDate).slice(0, 10) === today) {
        const { waitingOrder, compare } = require('../utils/queueOrder');
        const ordered = waitingOrder(await WaitingQueue.getActiveQueue(appointment.doctorId, true, today));
        const ghost = { id: `preview-${appointment.id}`, status: 'scheduled', appointment };
        const ahead = ordered.filter((e) => compare(e, ghost) < 0).length;
        return {
          position: ahead + 1,
          peopleAhead: ahead,
          estimatedWaitMinutes: null,
          status: 'scheduled',
          queueEntryId: null,
          checkInTime: null,
          joinedAt: null,
          preview: true,
          appointment
        };
      }
      return null;
    }

    const { entry, position, peopleAhead, estimatedWaitMinutes } = positionInfo;

    return {
      position,
      peopleAhead,
      estimatedWaitMinutes,
      status: entry.status,
      queueEntryId: entry.id,
      checkInTime: entry.checkInTime || null,
      joinedAt: entry.joinedQueueAt,
      earlyOffer: rules.earlyStatus(entry),
      appointment: entry.appointment
    };
  }

  /**
   * Llamar al siguiente paciente (A4 & D1)
   */
  async callNextPatient(doctorId, user = null) {
    if (user && user.role !== 'admin' && (user.role !== 'doctor' || user.id !== parseInt(doctorId, 10))) {
      const err = new Error('No tienes permiso para llamar pacientes en esta cola');
      err.statusCode = 403;
      throw err;
    }

    this._assertRoomOpen(doctorId);

    const today = todayCaracas();
    const nextEntry = await WaitingQueue.callNext(doctorId, null, today);

    if (!nextEntry) {
      return null;
    }

    // A5: Emitir notificación al paciente directamente en /waiting-room a su room user:{id}
    this._emitToPatient(nextEntry.patientId, WAITING_ROOM_EVENTS.WR_YOUR_TURN, {
      message: '¡Es tu turno! Por favor dirígete al consultorio.',
      appointmentId: nextEntry.appointmentId,
      queueEntryId: nextEntry.id
    });

    // Actualizar colas
    this._emitQueueUpdate(doctorId);
    this._emitPublicQueue(doctorId);

    // Recalcular tiempos para los demás
    await this._recalculateAndNotify(doctorId);

    return nextEntry;
  }

  /**
   * DEF-24: la entrada debe seguir en la cola y su cita seguir confirmada o en curso.
   */
  async _assertCallable(entry, allowed = ['scheduled', 'waiting', 'en_route', 'checked_in', 'called']) {
    const appointment = await Appointment.findByPk(entry.appointmentId, {
      attributes: ['id', 'status', 'appointmentDate', 'appointmentTime', 'appointmentType']
    });
    if (!allowed.includes(entry.status) || !appointment || !['confirmed', 'in_progress'].includes(appointment.status)) {
      const err = new Error('Este paciente ya no está en la sala (su cita fue cancelada o cerrada).');
      err.statusCode = 409;
      err.code = 'APPOINTMENT_NOT_ACTIVE';
      throw err;
    }
    const date = String(appointment.appointmentDate || '').slice(0, 10);
    if (date && date !== todayCaracas()) {
      throw rules.ruleError('APPOINTMENT_NOT_TODAY', 'Esta cita no es de hoy.');
    }
    return appointment;
  }

  /** DEC-22: solo se llama con la sala abierta. */
  _assertRoomOpen(doctorId) {
    if (!doctorPresence.canCall(doctorId)) {
      throw rules.ruleError('ROOM_CLOSED', 'La sala no está abierta. El médico debe ponerse en «Atendiendo» para llamar pacientes.');
    }
  }

  /**
   * Llamar a un paciente específico (A4 & D1)
   */
  async callSpecificPatient(queueEntryId, user = null) {
    const entry = await WaitingQueue.findByPk(queueEntryId);

    if (!entry) {
      const err = new Error('Paciente no encontrado en la cola');
      err.statusCode = 404;
      throw err;
    }

    if (user) {
      this._assertAccess(entry, user, ['doctor']);
    }

    // DEF-24: solo se llama a quien sigue en la cola y con la cita activa
    const appointment = await this._assertCallable(entry);
    this._assertRoomOpen(entry.doctorId);

    // DEF-29: uno a la vez; si hay otro llamado o en consulta hoy, se explica por qué no
    const other = await WaitingQueue.findOne({
      where: { doctorId: entry.doctorId, status: { [Op.in]: ['called', 'in_consultation'] }, id: { [Op.ne]: entry.id } },
      include: [{ model: Appointment, as: 'appointment', where: { appointmentDate: todayCaracas() }, required: true, attributes: ['id'] }]
    });
    if (other) {
      const err = new Error(await WaitingQueue.activeCallMessage(other));
      err.statusCode = 409;
      err.code = other.status === 'called' ? 'PATIENT_ALREADY_CALLED' : 'CONSULTATION_IN_PROGRESS';
      throw err;
    }

    // DEC-22: a quien no ha llegado, desde 15 min antes de su cita o si aceptó adelantarla
    const early = rules.callBlock(entry, appointment, nowMinutesCaracas());
    if (early) throw rules.ruleError(early.code, early.message);

    entry.status = 'called';
    entry.calledTime = new Date();
    entry.notificationTurnSent = true;
    await entry.save();

    // A5: Emitir notificación al paciente a su room user:{id}
    this._emitToPatient(entry.patientId, WAITING_ROOM_EVENTS.WR_YOUR_TURN, {
      message: '¡Es tu turno! Por favor dirígete al consultorio.',
      appointmentId: entry.appointmentId,
      queueEntryId: entry.id
    });

    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);
    await this._recalculateAndNotify(entry.doctorId);

    return entry;
  }

  /**
   * Ofrecer adelantar la cita a quien todavía no ha llegado (DEC-22). El paciente decide:
   * solo con un Sí se le puede llamar antes de su hora.
   */
  async offerEarly(queueEntryId, user) {
    const entry = await WaitingQueue.findByPk(queueEntryId);
    if (!entry) {
      const err = new Error('Paciente no encontrado en la cola');
      err.statusCode = 404;
      throw err;
    }
    this._assertAccess(entry, user, ['doctor']);
    const appointment = await this._assertCallable(entry, rules.NOT_ARRIVED);
    this._assertRoomOpen(entry.doctorId);
    if (!rules.callBlock(entry, appointment, nowMinutesCaracas())) {
      throw rules.ruleError('CAN_CALL_NOW', 'Ya puedes llamar a este paciente.');
    }
    const previous = rules.earlyStatus(entry);
    if (previous === 'pending') throw rules.ruleError('OFFER_PENDING', 'Ya le ofreciste adelantar. Falta su respuesta.');
    if (previous === 'declined') throw rules.ruleError('OFFER_DECLINED', 'El paciente respondió que no puede venir antes.');

    entry.metadata = { ...(entry.metadata || {}), earlyOffer: { status: 'pending', at: new Date().toISOString() } };
    await entry.save();
    notificationService.notifyLater(entry.patientId, {
      type: 'early_offer', title: 'Tu médico puede atenderte antes',
      body: `Tu cita es a las ${rules.label(rules.toMinutes(appointment.appointmentTime))}. ¿Puedes venir antes? Responde en tu sala.`,
      url: `/sala-espera/${entry.appointmentId}`, tag: `adelantar-${entry.id}`
    });
    this._emitQueueUpdate(entry.doctorId);
    return entry;
  }

  /** Respuesta del paciente a la oferta de adelantar. Con No conserva su hora y su lugar. */
  async answerEarlyOffer(queueEntryId, user, accept) {
    const entry = await WaitingQueue.findByPk(queueEntryId);
    if (!entry) {
      const err = new Error('Entrada de cola no encontrada');
      err.statusCode = 404;
      throw err;
    }
    this._assertAccess(entry, user, ['patient']);
    if (rules.earlyStatus(entry) !== 'pending' || !rules.NOT_ARRIVED.includes(entry.status)) {
      throw rules.ruleError('NO_PENDING_OFFER', 'Esta oferta ya no está disponible. Tu cita sigue a su hora.');
    }
    await this._assertCallable(entry, rules.NOT_ARRIVED);
    entry.metadata = {
      ...entry.metadata,
      earlyOffer: { ...entry.metadata.earlyOffer, status: accept ? 'accepted' : 'declined', answeredAt: new Date().toISOString() }
    };
    if (accept) entry.status = 'en_route';
    await entry.save();
    notificationService.nameOf(entry.patientId).then((name) => notificationService.notify(entry.doctorId, {
      type: 'early_answer', title: accept ? 'El paciente viene antes' : 'El paciente no puede venir antes',
      body: accept ? `${name} aceptó adelantar su cita.` : `${name} mantiene su cita a la hora acordada.`,
      url: '/medico/sala-espera', tag: `adelantar-${entry.id}`
    })).catch(() => {});
    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);
    return entry;
  }

  /**
   * Quitar el llamado: el paciente vuelve a la espera. Sin esto, quien aceptó adelantar y se demora
   * dejaría al médico sin poder llamar a nadie hasta la hora de la cita.
   */
  async undoCall(queueEntryId, user) {
    const entry = await WaitingQueue.findByPk(queueEntryId);
    if (!entry) {
      const err = new Error('Paciente no encontrado en la cola');
      err.statusCode = 404;
      throw err;
    }
    this._assertAccess(entry, user, ['doctor']);
    if (entry.status !== 'called') throw rules.ruleError('NOT_CALLED', 'Este paciente no está llamado.');
    entry.status = entry.checkInTime ? 'checked_in' : 'waiting';
    entry.calledTime = null;
    entry.notificationTurnSent = false;
    if (entry.metadata?.earlyOffer) {
      entry.metadata = { ...entry.metadata, earlyOffer: { ...entry.metadata.earlyOffer, status: 'expired' } };
    }
    await entry.save();
    notificationService.notifyLater(entry.patientId, {
      type: 'call_undone', title: 'Vuelves a la espera',
      body: 'El consultorio te avisará de nuevo cuando sea tu turno.',
      url: `/sala-espera/${entry.appointmentId}`, tag: 'turno'
    });
    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);
    return entry;
  }

  /**
   * Iniciar consulta (A4 & A6). arrived = el médico confirma que el paciente ya llegó.
   */
  async startConsultation(queueEntryId, user = null, { arrived = false } = {}) {
    const entry = await WaitingQueue.findByPk(queueEntryId);
    if (!entry) {
      const err = new Error('Entrada no encontrada');
      err.statusCode = 404;
      throw err;
    }

    if (user) {
      this._assertAccess(entry, user, ['doctor']);
    }

    const target = await this._assertCallable(entry, ['scheduled', 'waiting', 'en_route', 'checked_in', 'called', 'in_consultation']);
    if (!rules.hasArrived(entry, target)) {
      if (!arrived) {
        throw rules.ruleError('PATIENT_NOT_ARRIVED', 'El paciente todavía no ha llegado. Marca «Ya llegó» para iniciar la consulta.');
      }
      entry.checkInTime = new Date();
      await entry.save();
    }

    const updatedEntry = await WaitingQueue.startConsultation(queueEntryId);

    // Actualizar cita a in_progress
    const appointment = await Appointment.findByPk(entry.appointmentId);
    if (appointment) {
      await appointment.addStatusHistory('in_progress', 'Consulta iniciada', actorOf(user, 'doctor'));
    }

    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);

    return updatedEntry;
  }

  /**
   * Finalizar consulta (A6: sincronizado con appointmentService.completeAppointment)
   */
  async endConsultation(queueEntryId, user = null, notesData = {}) {
    const entry = await WaitingQueue.findByPk(queueEntryId);

    if (!entry) {
      const err = new Error('Entrada no encontrada');
      err.statusCode = 404;
      throw err;
    }

    if (user) {
      this._assertAccess(entry, user, ['doctor']);
    }

    // A6: Delegar en appointmentService.completeAppointment para guardar notas y cerrar estado
    await appointmentService.completeAppointment(entry.appointmentId, user || { id: entry.doctorId, role: 'doctor' }, notesData);

    // Actualizar cola y notificar
    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);
    await this._recalculateAndNotify(entry.doctorId);

    const freshEntry = await WaitingQueue.findByPk(queueEntryId);
    return freshEntry;
  }

  /**
   * Marcar paciente como no-show (A6: sincronizado con appointmentService.markAppointmentNoShow)
   */
  async markNoShow(queueEntryId, user = null) {
    const entry = await WaitingQueue.findByPk(queueEntryId);

    if (!entry) {
      const err = new Error('Entrada no encontrada');
      err.statusCode = 404;
      throw err;
    }

    if (user) {
      this._assertAccess(entry, user, ['doctor']);
    }

    await appointmentService.markAppointmentNoShow(entry.appointmentId, user || { id: entry.doctorId, role: 'doctor' });

    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);
    await this._recalculateAndNotify(entry.doctorId);

    const freshEntry = await WaitingQueue.findByPk(queueEntryId);
    return freshEntry;
  }

  /**
   * Cancelar turno (A6: cancela también la cita con cancelAppointment)
   */
  async cancelTurn(queueEntryId, user = null, reason = 'Cancelado por el paciente') {
    const entry = await WaitingQueue.findByPk(queueEntryId);

    if (!entry) {
      const err = new Error('Entrada no encontrada');
      err.statusCode = 404;
      throw err;
    }

    if (user) {
      this._assertAccess(entry, user, ['patient', 'doctor']);
    }

    const cancelledBy = user && user.role === 'doctor' ? 'doctor' : 'patient';
    if (cancelledBy === 'patient') {
      // Regla de la sala (13/12): el paciente que cancela su turno sale de la cola de hoy,
      // pero su cita NO se cancela (cancelar la cita es otra acción, en Mis citas).
      const appointment = await Appointment.findByPk(entry.appointmentId);
      await appointmentService._closeQueueEntry(appointment || { id: entry.appointmentId });
    } else {
      await appointmentService.cancelAppointment(entry.appointmentId, cancelledBy, reason);
    }

    this._emitQueueUpdate(entry.doctorId);
    this._emitPublicQueue(entry.doctorId);
    await this._recalculateAndNotify(entry.doctorId);

    const freshEntry = await WaitingQueue.findByPk(queueEntryId);
    return freshEntry;
  }

  /**
   * Obtener estadísticas del día
   */
  async getDayStats(doctorId, date = null) {
    return await this._dayStats(doctorId, date || todayCaracas());
  }

  // ==========================================
  // METODOS PRIVADOS
  // ==========================================

  /**
   * Emitir actualización de cola privada al doctor via WebSocket (con nombres completos)
   */
  async _emitQueueUpdate(doctorId) {
    try {
      const io = getIO();
      const queueData = await this.getDoctorQueue(doctorId);

      // Emitir solo a la room privada del doctor
      io.of('/waiting-room')
        .to(`doctor:${doctorId}`)
        .emit(WAITING_ROOM_EVENTS.WR_QUEUE_UPDATE, queueData);

    } catch (error) {
      console.error('[WaitingRoomService] Error emitting queue update:', error.message);
    }
  }

  /**
   * A5: Emitir actualización de cola pública a la sala queue-public:{doctorId}
   * Solo incluye iniciales, posición, estado y tiempo estimado (sin datos personales)
   */
  async _emitPublicQueue(doctorId) {
    try {
      const io = getIO();
      const queueData = await this.getDoctorQueue(doctorId);

      const publicQueue = {
        // DEF-22: mismo criterio que GET /queue/:doctorId
        queue: queueData.queue.filter((entry) => entry.status !== 'in_consultation').map((entry, index) => ({
          position: index + 1,
          status: entry.status,
          patient: {
            initials: entry.patient.initials
          },
          estimatedWaitMinutes: entry.estimatedWaitMinutes
        })),
        stats: {
          totalWaiting: queueData.stats.totalWaiting,
          avgWaitTime: queueData.stats.avgWaitTime
        }
      };

      io.of('/waiting-room')
        .to(`queue-public:${doctorId}`)
        .emit(WAITING_ROOM_EVENTS.WR_QUEUE_UPDATE, publicQueue);

      const chairs = await this.getChairsVisualization(doctorId);
      io.of('/waiting-room')
        .to(`queue-public:${doctorId}`)
        .emit('chairs_update', chairs);

    } catch (error) {
      console.error('[WaitingRoomService] Error emitting public queue:', error.message);
    }
  }

  /**
   * A5: Emitir directamente al paciente por su room personal en /waiting-room
   */
  _emitToPatient(patientId, event, data) {
    try {
      const io = getIO();
      io.of('/waiting-room')
        .to(`user:${patientId}`)
        .emit(event, data);
    } catch (error) {
      console.error('[WaitingRoomService] Error emitting to patient:', error.message);
    }
    // Aviso push para quien salió de la app (QA Nacho 08/12)
    if (event === WAITING_ROOM_EVENTS.WR_YOUR_TURN || event === WAITING_ROOM_EVENTS.WR_ALMOST_YOUR_TURN) {
      const turn = event === WAITING_ROOM_EVENTS.WR_YOUR_TURN;
      notificationService.notifyLater(patientId, {
        type: turn ? 'turn' : 'almost_turn',
        title: turn ? '¡Es tu turno!' : 'Ya casi es tu turno',
        body: (data && data.message) || (turn ? 'Dirígete al consultorio.' : 'Prepárate para tu consulta.'),
        url: data && data.appointmentId ? `/sala-espera/${data.appointmentId}` : '/paciente/mis-citas',
        tag: turn ? 'turno' : 'casi-turno'
      });
    }
  }

  /**
   * Recalcular tiempos DINÁMICAMENTE basándose en el progreso real del día (A2)
   */
  async _recalculateDynamicTimes(doctorId) {
    const today = todayCaracas();
    const stats = await this._dayStats(doctorId, today);

    // Obtener todas las entradas activas del día ordenadas por hora de cita
    const activeEntries = await WaitingQueue.findAll({
      where: {
        doctorId,
        status: { [Op.in]: ['scheduled', 'waiting', 'en_route', 'checked_in', 'called'] }
      },
      include: [{
        model: Appointment,
        as: 'appointment',
        where: { appointmentDate: today },
        required: true,
        attributes: ['appointmentTime', 'duration']
      }],
      order: [['position', 'ASC']]
    });

    if (activeEntries.length === 0) return;

    const avgRealTime = stats.avgConsultationTime || this.defaultConsultationTime;
    const currentTime = nowMinutesCaracas();

    let accumulatedDelay = 0;

    // Verificar si hay consulta en progreso hoy
    const inProgress = await WaitingQueue.findOne({
      where: {
        doctorId,
        status: 'in_consultation'
      },
      include: [{
        model: Appointment,
        as: 'appointment',
        where: { appointmentDate: today },
        required: true
      }]
    });

    if (inProgress && inProgress.consultationStart) {
      const consultationMinutes = Math.round((new Date() - new Date(inProgress.consultationStart)) / 60000);
      const expectedDuration = inProgress.appointment?.duration || avgRealTime;

      if (consultationMinutes > expectedDuration) {
        accumulatedDelay = consultationMinutes - expectedDuration;
      }
    }

    // Actualizar estimaciones para cada entrada
    let position = 0;
    for (const entry of activeEntries) {
      const appointmentTimeStr = entry.appointment?.appointmentTime || '08:00';
      const [hours, minutes] = appointmentTimeStr.split(':').map(Number);
      const appointmentMinutes = hours * 60 + minutes;

      const waitMinutesFromPosition = position * avgRealTime;
      const estimatedStartTime = appointmentMinutes + waitMinutesFromPosition + accumulatedDelay;
      const minutesFromNow = Math.max(0, estimatedStartTime - currentTime);

      entry.estimatedWaitMinutes = minutesFromNow;
      await entry.save();

      position++;
    }
  }

  /**
   * Recalcular tiempos y enviar notificaciones progresivas (A2 & A5)
   */
  async _recalculateAndNotify(doctorId) {
    await this._recalculateDynamicTimes(doctorId);

    const today = todayCaracas();
    const stats = await this._dayStats(doctorId, today);
    const avgTime = stats.avgConsultationTime || this.defaultConsultationTime;

    const queue = await WaitingQueue.findAll({
      where: {
        doctorId,
        status: { [Op.in]: ['waiting', 'en_route', 'checked_in'] }
      },
      include: [{
        model: Appointment,
        as: 'appointment',
        where: { appointmentDate: today },
        required: true
      }],
      order: [['position', 'ASC']]
    });

    // Enviar notificaciones progresivas
    for (const entry of queue) {
      if (entry.position === 5 && !entry.notification5Sent) {
        entry.notification5Sent = true;
        await entry.save();
        this._emitToPatient(entry.patientId, WAITING_ROOM_EVENTS.WR_POSITION_UPDATE, {
          message: 'Faltan 5 personas para tu turno. Tiempo estimado: ' + (entry.estimatedWaitMinutes || avgTime * 5) + ' min',
          position: 5,
          estimatedMinutes: entry.estimatedWaitMinutes,
          type: '5_remaining'
        });
      }

      if (entry.position === 2 && !entry.notification2Sent) {
        entry.notification2Sent = true;
        await entry.save();
        this._emitToPatient(entry.patientId, WAITING_ROOM_EVENTS.WR_ALMOST_YOUR_TURN, {
          message: 'Faltan 2 personas. ¡Prepárate para tu consulta!',
          position: 2,
          estimatedMinutes: entry.estimatedWaitMinutes,
          type: '2_remaining'
        });
      }

      if (entry.position === 1 && !entry.notificationNextSent) {
        entry.notificationNextSent = true;
        await entry.save();
        this._emitToPatient(entry.patientId, WAITING_ROOM_EVENTS.WR_ALMOST_YOUR_TURN, {
          message: '¡Eres el siguiente! Dirígete al consultorio.',
          position: 1,
          type: 'next'
        });
      }

      this._emitToPatient(entry.patientId, WAITING_ROOM_EVENTS.WR_POSITION_UPDATE, {
        position: entry.position,
        estimatedMinutes: entry.estimatedWaitMinutes,
        queueEntryId: entry.id
      });
    }
  }

  /**
   * Generar visualización de "sillitas" (A2: solo citas de hoy)
   */
  async getChairsVisualization(doctorId, maxChairs = 10) {
    const today = todayCaracas();
    // DEF-22 / DEF-31: mismas personas y mismo orden que la lista del médico y "personas delante"
    const queue = await WaitingQueue.getActiveQueue(doctorId, true, today);
    const ordered = waitingOrder(queue);

    const chairs = [];
    for (let i = 1; i <= maxChairs; i++) {
      const occupant = ordered[i - 1];

      chairs.push({
        position: i,
        occupied: !!occupant,
        status: occupant ? occupant.status : 'empty',
        patient: occupant ? {
          initials: `${occupant.patient.firstName[0]}${occupant.patient.lastName[0]}`,
          isCheckedIn: occupant.status === 'checked_in',
          isCalled: occupant.status === 'called',
          isInConsultation: occupant.status === 'in_consultation'
        } : null
      });
    }

    return {
      chairs,
      totalInQueue: queue.length,
      inConsultation: queue.filter(e => e.status === 'in_consultation').length > 0
    };
  }
}

module.exports = new WaitingRoomService();
