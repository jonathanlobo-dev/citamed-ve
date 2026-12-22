/**
 * WaitingQueue Model - CITAMED.VE
 * M03 - Sala de Espera Virtual
 *
 * La joya de la corona: Sistema de cola en tiempo real
 * que permite a pacientes ver su posicion y tiempo estimado
 */

const { DataTypes, Op } = require('sequelize');

module.exports = (sequelize) => {
  const WaitingQueue = sequelize.define('WaitingQueue', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },

    appointmentId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
      field: 'appointment_id',
      references: {
        model: 'appointments',
        key: 'id'
      },
      onDelete: 'CASCADE'
    },

    doctorId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'doctor_id',
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'CASCADE'
    },

    patientId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'patient_id',
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'CASCADE'
    },

    // Posicion actual en la cola
    position: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: 1
      }
    },

    // Posicion original al entrar a la cola
    originalPosition: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'original_position',
      validate: {
        min: 1
      }
    },

    // Estado en la cola - Sistema de Cola Inteligente por Hora de Cita
    status: {
      type: DataTypes.ENUM(
        'scheduled',       // FASE 1: Cita agendada, posición calculada por hora de cita
        'waiting',         // FASE 2: En cola virtual activa (día de la cita)
        'en_route',        // FASE 2.5: En camino al consultorio
        'checked_in',      // FASE 3: Llegó físicamente al consultorio
        'called',          // Fue llamado por el doctor
        'in_consultation', // En consulta
        'completed',       // Consulta completada
        'cancelled',       // Canceló su turno
        'no_show'          // No se presentó
      ),
      defaultValue: 'scheduled'
    },

    // Timestamps de la cola
    joinedQueueAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'joined_queue_at',
      comment: 'Cuando entro a la cola virtual'
    },

    checkInTime: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'check_in_time',
      comment: 'Cuando hizo check-in fisico'
    },

    calledTime: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'called_time',
      comment: 'Cuando fue llamado'
    },

    consultationStart: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'consultation_start',
      comment: 'Inicio de consulta'
    },

    consultationEnd: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'consultation_end',
      comment: 'Fin de consulta'
    },

    // Tiempos estimados y reales
    estimatedWaitMinutes: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'estimated_wait_minutes',
      comment: 'Tiempo estimado de espera en minutos'
    },

    actualWaitMinutes: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'actual_wait_minutes',
      comment: 'Tiempo real de espera en minutos'
    },

    consultationDurationMinutes: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'consultation_duration_minutes',
      comment: 'Duracion de la consulta en minutos'
    },

    // Notificaciones progresivas
    notification5Sent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'notification_5_sent',
      comment: 'Notificacion "Faltan 5 personas"'
    },

    notification2Sent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'notification_2_sent',
      comment: 'Notificacion "Faltan 2 personas"'
    },

    notificationNextSent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'notification_next_sent',
      comment: 'Notificacion "Eres el siguiente"'
    },

    notificationTurnSent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'notification_turn_sent',
      comment: 'Notificacion "Es tu turno"'
    },

    // Rating post-consulta
    patientRating: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'patient_rating',
      validate: {
        min: 1,
        max: 5
      },
      comment: 'Calificacion del paciente sobre la experiencia'
    },

    // Metadatos
    metadata: {
      type: DataTypes.JSONB,
      defaultValue: {},
      comment: 'Datos adicionales como device, location, etc.'
    }

  }, {
    tableName: 'waiting_queue',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['appointment_id'], unique: true },
      { fields: ['doctor_id'] },
      { fields: ['patient_id'] },
      { fields: ['status'] },
      { fields: ['doctor_id', 'status'] },
      { fields: ['doctor_id', 'position'] },
      { fields: ['joined_queue_at'] }
    ]
  });

  // ========================================
  // METODOS ESTATICOS
  // ========================================

  /**
   * Obtiene la cola activa de un doctor
   * Incluye citas 'scheduled' (agendadas) y estados activos
   */
  WaitingQueue.getActiveQueue = async function(doctorId, includeScheduled = true, targetDate = null) {
    const { todayCaracas } = require('../utils/dateCaracas');
    const dateToFilter = targetDate || todayCaracas();

    const activeStatuses = ['waiting', 'en_route', 'checked_in', 'called', 'in_consultation'];
    if (includeScheduled) {
      activeStatuses.unshift('scheduled');
    }

    return await this.findAll({
      where: {
        doctorId,
        status: {
          [Op.in]: activeStatuses
        }
      },
      order: [['position', 'ASC']],
      include: [
        {
          model: sequelize.models.Appointment,
          as: 'appointment',
          where: { appointmentDate: dateToFilter },
          required: true,
          attributes: ['id', 'appointmentTime', 'appointmentDate', 'appointmentType', 'reasonForVisit', 'duration', 'status']
        },
        {
          model: sequelize.models.User,
          as: 'patient',
          attributes: ['id', 'firstName', 'lastName', 'email', 'phone']
        }
      ]
    });
  };

  /**
   * Obtiene la posicion de un paciente en la cola
   */
  WaitingQueue.getPatientPosition = async function(appointmentId) {
    const { todayCaracas } = require('../utils/dateCaracas');
    const entry = await this.findOne({
      where: { appointmentId },
      include: [
        {
          model: sequelize.models.Appointment,
          as: 'appointment'
        }
      ]
    });

    if (!entry) return null;

    const aptDate = entry.appointment?.appointmentDate || todayCaracas();

    // Misma regla y mismo cálculo que la lista del médico y las sillas (DEF-19, DEF-22, DEF-31)
    const { waitingOrder, compare } = require('../utils/queueOrder');
    const dayQueue = await this.getActiveQueue(entry.doctorId, true, String(aptDate).slice(0, 10));
    const ordered = waitingOrder(dayQueue);
    const idx = ordered.findIndex((e) => e.id === entry.id);
    // Cita pendiente (vista previa): no está en la cuenta; se muestra dónde quedaría si la confirman
    const aheadCount = idx >= 0 ? idx : ordered.filter((e) => compare(e, entry) < 0).length;

    return {
      entry,
      // DEF-22: el turno que ve el paciente es su lugar real en la regla de la sala
      position: aheadCount + 1,
      storedPosition: entry.position,
      peopleAhead: aheadCount,
      estimatedWaitMinutes: entry.estimatedWaitMinutes
    };
  };

  /**
   * Agregar paciente a la cola (método legacy - usa orden de llegada)
   */
  WaitingQueue.addToQueue = async function(appointmentId, doctorId, patientId, avgConsultationTime = 20) {
    // Obtener la ultima posicion
    const lastInQueue = await this.findOne({
      where: {
        doctorId,
        status: { [Op.in]: ['scheduled', 'waiting', 'en_route', 'checked_in', 'called', 'in_consultation'] }
      },
      order: [['position', 'DESC']]
    });

    const newPosition = lastInQueue ? lastInQueue.position + 1 : 1;

    // Calcular tiempo estimado
    const peopleAhead = newPosition - 1;
    const estimatedWaitMinutes = peopleAhead * avgConsultationTime;

    const entry = await this.create({
      appointmentId,
      doctorId,
      patientId,
      position: newPosition,
      originalPosition: newPosition,
      estimatedWaitMinutes,
      status: 'waiting'
    });

    return entry;
  };

  /**
   * Agregar paciente a la cola por HORA DE CITA
   * La posición se calcula automáticamente basándose en el orden de las citas del día
   * Cuando hay citas a la misma hora, se usa el orden de booking (createdAt) como desempate
   * Esto permite que al agendar, el paciente ya sepa su posición exacta
   */
  WaitingQueue.addToQueueByAppointmentTime = async function(appointment, avgConsultationTime = 30, existingTransaction = null) {
    const { id: appointmentId, doctorId, patientId, appointmentDate, appointmentTime, duration, createdAt } = appointment;

    // Usar transacción existente o crear una nueva
    const transaction = existingTransaction || await sequelize.transaction();
    const shouldCommit = !existingTransaction; // Solo commit si creamos la transacción

    try {
      // 1. Obtener todas las citas del día para este doctor que ya tienen entrada en cola
      const existingEntries = await this.findAll({
        where: {
          doctorId,
          status: { [Op.notIn]: ['completed', 'cancelled', 'no_show'] }
        },
        include: [{
          model: sequelize.models.Appointment,
          as: 'appointment',
          where: {
            appointmentDate,
            status: { [Op.notIn]: ['cancelled_patient', 'cancelled_doctor', 'rescheduled'] }
          },
          required: true
        }],
        order: [
          [{ model: sequelize.models.Appointment, as: 'appointment' }, 'appointmentTime', 'ASC'],
          [{ model: sequelize.models.Appointment, as: 'appointment' }, 'createdAt', 'ASC'] // Desempate por orden de booking
        ],
        transaction
      });

      // 2. Calcular la posición basada en hora de cita + orden de booking como desempate
      let newPosition = 1;

      for (const entry of existingEntries) {
        const existingTime = entry.appointment.appointmentTime;
        const existingCreatedAt = entry.appointment.createdAt;

        // Incrementar posición si:
        // - La cita existente es ANTES en hora, O
        // - La cita existente es a la MISMA hora pero fue reservada ANTES
        if (existingTime < appointmentTime) {
          newPosition++;
        } else if (existingTime === appointmentTime && existingCreatedAt < createdAt) {
          newPosition++;
        }
      }

      // 3. Recalcular posiciones de citas que deben ir después
      for (const entry of existingEntries) {
        const existingTime = entry.appointment.appointmentTime;
        const existingCreatedAt = entry.appointment.createdAt;

        // Mover si la cita existente debe ir DESPUÉS de la nueva
        const shouldMoveBack = (
          existingTime > appointmentTime ||
          (existingTime === appointmentTime && existingCreatedAt >= createdAt)
        );

        if (shouldMoveBack && entry.position >= newPosition) {
          entry.position = entry.position + 1;
          await entry.save({ transaction });
        }
      }

      // 4. Calcular tiempo de espera estimado basado en citas anteriores
      const appointmentsAhead = existingEntries.filter(e => {
        const existingTime = e.appointment.appointmentTime;
        const existingCreatedAt = e.appointment.createdAt;
        return existingTime < appointmentTime ||
               (existingTime === appointmentTime && existingCreatedAt < createdAt);
      });

      let accumulatedTime = 0;
      for (const entry of appointmentsAhead) {
        accumulatedTime += entry.appointment.duration || avgConsultationTime;
      }

      const estimatedWaitMinutes = accumulatedTime;

      // 5. Crear la entrada en la cola
      const entry = await this.create({
        appointmentId,
        doctorId,
        patientId,
        position: newPosition,
        originalPosition: newPosition,
        estimatedWaitMinutes,
        status: 'scheduled',
        metadata: {
          scheduledAppointmentTime: appointmentTime,
          appointmentDuration: duration || avgConsultationTime,
          calculatedAt: new Date().toISOString(),
          bookingOrder: createdAt ? createdAt.toISOString() : new Date().toISOString()
        }
      }, { transaction });

      if (shouldCommit) {
        await transaction.commit();
      }

      return {
        entry,
        position: newPosition,
        estimatedWaitMinutes,
        appointmentsAhead: appointmentsAhead.length,
        scheduledTime: appointmentTime
      };
    } catch (error) {
      if (shouldCommit) {
        await transaction.rollback();
      }
      throw error;
    }
  };

  /**
   * Recalcular todas las posiciones de un día basándose en hora de cita
   * Usa orden de booking (createdAt) como desempate para citas a la misma hora
   */
  WaitingQueue.recalculatePositionsByAppointmentTime = async function(doctorId, appointmentDate) {
    const transaction = await sequelize.transaction();

    try {
      const entries = await this.findAll({
        where: {
          doctorId,
          status: { [Op.notIn]: ['completed', 'cancelled', 'no_show'] }
        },
        include: [{
          model: sequelize.models.Appointment,
          as: 'appointment',
          where: {
            appointmentDate,
            status: { [Op.notIn]: ['cancelled_patient', 'cancelled_doctor', 'rescheduled'] }
          },
          required: true
        }],
        order: [
          [{ model: sequelize.models.Appointment, as: 'appointment' }, 'appointmentTime', 'ASC'],
          [{ model: sequelize.models.Appointment, as: 'appointment' }, 'createdAt', 'ASC'] // Desempate por orden de booking
        ],
        transaction
      });

      let position = 1;
      let accumulatedTime = 0;

      for (const entry of entries) {
        entry.position = position;
        entry.estimatedWaitMinutes = accumulatedTime;
        await entry.save({ transaction });

        accumulatedTime += entry.appointment.duration || 30;
        position++;
      }

      await transaction.commit();
      return entries;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  };

  /**
   * Llamar al siguiente paciente
   */
  // Mensaje para el médico cuando ya hay alguien llamado o en consulta (DEF-29)
  async function activeCallMessage(active) {
    let who = 'otro paciente';
    try {
      const u = await sequelize.models.User.findByPk(active.patientId, { attributes: ['firstName', 'lastName'] });
      if (u) who = `${u.firstName || ''} ${u.lastName || ''}`.trim() || who;
    } catch { /* el nombre es opcional */ }
    return active.status === 'called'
      ? `Ya llamaste a ${who}. Inicia su consulta o márcalo como No asistió antes de llamar a otro.`
      : `Ya tienes en consulta a ${who}. Finaliza esa consulta antes de llamar a otro.`;
  }
  WaitingQueue.activeCallMessage = activeCallMessage;

  WaitingQueue.callNext = async function(doctorId, existingTransaction = null, targetDate = null) {
    const { todayCaracas } = require('../utils/dateCaracas');
    const dateToFilter = targetDate || todayCaracas();
    const transaction = existingTransaction || await sequelize.transaction();
    const shouldCommit = !existingTransaction;

    try {
      // Un médico llama a un paciente a la vez: bloquear su cola del día mientras se decide
      // (dos pestañas o dos toques simultáneos no pueden llamar a dos personas).
      await sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:k))', {
        replacements: { k: `wq-call-${doctorId}-${dateToFilter}` }, transaction
      });

      // Si ya hay alguien llamado o en consulta hoy, no se llama a otro
      const active = await this.findOne({
        where: { doctorId, status: { [Op.in]: ['called', 'in_consultation'] } },
        include: [{
          model: sequelize.models.Appointment,
          as: 'appointment',
          where: { appointmentDate: dateToFilter },
          required: true
        }],
        transaction
      });
      if (active) {
        // DEF-33: el rollback lo hace el catch de abajo (antes se hacía dos veces y salía un error técnico)
        // DEF-29: decir por qué no se llama a nadie, en vez de "no hay más pacientes"
        const err = new Error(await activeCallMessage(active));
        err.statusCode = 409;
        err.code = active.status === 'called' ? 'PATIENT_ALREADY_CALLED' : 'CONSULTATION_IN_PROGRESS';
        throw err;
      }

      // Siguiente = el primero de la regla de la sala (DEC-04), la misma que ven el médico en su lista
      // y el paciente en "personas delante" (DEF-31): llegados por hora de cita y luego no llegados por
      // hora de cita; quien volvió a la sala va al final de su grupo.
      const { waitingOrder } = require('../utils/queueOrder');
      const candidates = await this.findAll({
        where: {
          doctorId,
          status: { [Op.in]: ['scheduled', 'waiting', 'en_route', 'checked_in'] }
        },
        include: [{
          model: sequelize.models.Appointment,
          as: 'appointment',
          where: { appointmentDate: dateToFilter },
          required: true
        }],
        transaction
      });
      // DEC-22: se salta a quien no ha llegado y le falta más de 15 min para su cita
      const rules = require('../utils/roomRules');
      const { nowMinutesCaracas } = require('../utils/dateCaracas');
      const ordered = waitingOrder(candidates);
      const nowMin = nowMinutesCaracas();
      const next = ordered.find((e) => !rules.callBlock(e, e.appointment, nowMin)) || null;
      if (!next && ordered.length) {
        const early = rules.callBlock(ordered[0], ordered[0].appointment, nowMin);
        throw rules.ruleError(early.code, early.message);
      }

      if (!next) {
        if (shouldCommit) await transaction.rollback();
        return null;
      }

      // Actualizar estado
      next.status = 'called';
      next.calledTime = new Date();
      next.notificationTurnSent = true;
      await next.save({ transaction });

      if (shouldCommit) await transaction.commit();
      return next;
    } catch (error) {
      if (shouldCommit) await transaction.rollback();
      throw error;
    }
  };

  /**
   * Iniciar consulta
   */
  WaitingQueue.startConsultation = async function(queueEntryId) {
    const entry = await this.findByPk(queueEntryId);
    if (!entry) return null;

    // Calcular tiempo real de espera
    const actualWait = Math.round(
      (new Date() - new Date(entry.joinedQueueAt)) / 60000
    );

    entry.status = 'in_consultation';
    entry.consultationStart = new Date();
    entry.actualWaitMinutes = actualWait;
    await entry.save();

    return entry;
  };

  /**
   * Finalizar consulta
   */
  WaitingQueue.endConsultation = async function(queueEntryId) {
    const transaction = await sequelize.transaction();

    try {
      const entry = await this.findByPk(queueEntryId, { transaction });
      if (!entry) {
        await transaction.rollback();
        return null;
      }

      // Calcular duracion
      const duration = Math.round(
        (new Date() - new Date(entry.consultationStart)) / 60000
      );

      entry.status = 'completed';
      entry.consultationEnd = new Date();
      entry.consultationDurationMinutes = duration;
      await entry.save({ transaction });

      // Recalcular posiciones de los demas en la cola para el día de hoy
      const { todayCaracas } = require('../utils/dateCaracas');
      const today = todayCaracas();
      const entriesToShift = await this.findAll({
        where: {
          doctorId: entry.doctorId,
          position: { [Op.gt]: entry.position },
          status: { [Op.in]: ['waiting', 'checked_in'] }
        },
        include: [{
          model: sequelize.models.Appointment,
          as: 'appointment',
          where: { appointmentDate: today },
          required: true,
          attributes: ['id']
        }],
        transaction
      });
      const shiftIds = entriesToShift.map(e => e.id);
      if (shiftIds.length > 0) {
        await this.update(
          { position: sequelize.literal('position - 1') },
          {
            where: { id: { [Op.in]: shiftIds } },
            transaction
          }
        );
      }

      await transaction.commit();
      return entry;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  };

  /**
   * Recalcular tiempos estimados para toda la cola
   */
  WaitingQueue.recalculateEstimates = async function(doctorId, avgConsultationTime = 20) {
    const queue = await this.findAll({
      where: {
        doctorId,
        status: { [Op.in]: ['waiting', 'checked_in'] }
      },
      order: [['position', 'ASC']]
    });

    const updates = [];
    for (let i = 0; i < queue.length; i++) {
      const entry = queue[i];
      entry.estimatedWaitMinutes = i * avgConsultationTime;
      updates.push(entry.save());
    }

    await Promise.all(updates);
    return queue;
  };

  /**
   * Obtener pacientes que necesitan notificacion
   */
  WaitingQueue.getPatientsForNotification = async function(doctorId, position) {
    const notifications = [];

    // Faltan 5 personas
    if (position <= 5) {
      const patient5 = await this.findOne({
        where: {
          doctorId,
          position: position + 5,
          notification5Sent: false,
          status: { [Op.in]: ['waiting', 'checked_in'] }
        }
      });
      if (patient5) notifications.push({ type: '5_remaining', entry: patient5 });
    }

    // Faltan 2 personas
    if (position <= 2) {
      const patient2 = await this.findOne({
        where: {
          doctorId,
          position: position + 2,
          notification2Sent: false,
          status: { [Op.in]: ['waiting', 'checked_in'] }
        }
      });
      if (patient2) notifications.push({ type: '2_remaining', entry: patient2 });
    }

    // Siguiente
    if (position === 0) {
      const nextPatient = await this.findOne({
        where: {
          doctorId,
          position: 1,
          notificationNextSent: false,
          status: { [Op.in]: ['waiting', 'checked_in'] }
        }
      });
      if (nextPatient) notifications.push({ type: 'next', entry: nextPatient });
    }

    return notifications;
  };

  /**
   * Estadisticas de la cola del dia
   */
  WaitingQueue.getDayStats = async function(doctorId, date = null, fallbackConsultationMinutes = 20) {
    const { todayCaracas } = require('../utils/dateCaracas');
    const dateToFilter = date ? (typeof date === 'string' ? date : todayCaracas(date)) : todayCaracas();

    const entries = await this.findAll({
      where: {
        doctorId
      },
      include: [{
        model: sequelize.models.Appointment,
        as: 'appointment',
        where: { appointmentDate: dateToFilter },
        required: true
      }]
    });

    const completed = entries.filter(e => e.status === 'completed');
    const waitTimes = completed.map(e => e.actualWaitMinutes).filter(Boolean);
    const consultationTimes = completed.map(e => e.consultationDurationMinutes).filter(Boolean);

    return {
      totalPatients: entries.length,
      completedConsultations: completed.length,
      cancelled: entries.filter(e => e.status === 'cancelled').length,
      noShows: entries.filter(e => e.status === 'no_show').length,
      currentlyWaiting: entries.filter(e => ['waiting', 'checked_in'].includes(e.status)).length,
      avgWaitTime: waitTimes.length > 0
        ? Math.round(waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length)
        : 0,
      avgConsultationTime: consultationTimes.length > 0
        ? Math.round(consultationTimes.reduce((a, b) => a + b, 0) / consultationTimes.length)
        : fallbackConsultationMinutes // sin historial hoy: la duración que configuró el médico
    };
  };

  return WaitingQueue;
};
