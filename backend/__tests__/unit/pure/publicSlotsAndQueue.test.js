// DEF-04 / DEF-17: los horarios públicos usan el mismo cálculo que la reserva y no salen para médicos sin verificar.
// DEF-06: reprogramar y cancelar sacan la cita de la cola del día.
jest.mock('../../../src/config/logger', () => ({ logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() } }));

const mockTx = { commit: jest.fn(), rollback: jest.fn() };

jest.mock('../../../src/models', () => ({
  DoctorProfile: { findByPk: jest.fn() },
  DoctorAvailability: {},
  AvailabilityOverride: { getForDate: jest.fn() },
  Appointment: { findByPk: jest.fn(), findAll: jest.fn(), create: jest.fn() },
  WaitingQueue: { findOne: jest.fn(), findAll: jest.fn(), update: jest.fn(), addToQueueByAppointmentTime: jest.fn() },
  User: {}, PatientProfile: {}, Specialty: {}, Clinic: {}, ClinicLocation: {}, ClinicDoctor: {},
  sequelize: { transaction: jest.fn(), query: jest.fn().mockResolvedValue([]), literal: jest.fn((x) => x) }
}));
jest.mock('../../../src/services/notificationService', () => ({
  nameOf: jest.fn().mockResolvedValue('Paciente'), notify: jest.fn(), notifyLater: jest.fn(), whenText: jest.fn(() => 'hoy')
}));
jest.mock('../../../src/services/auditService', () => ({ log: jest.fn() }));

const db = require('../../../src/models');
const appointmentService = require('../../../src/services/appointmentService');
const doctorProfileService = require('../../../src/services/doctorProfileService');

describe('horarios públicos del médico', () => {
  const future = '2099-03-10';

  test('médico sin verificar: no devuelve horarios', async () => {
    db.DoctorProfile.findByPk.mockResolvedValue({ id: 9, isVerified: false });
    const spy = jest.spyOn(appointmentService, 'getAvailableSlots');
    const r = await doctorProfileService.getAvailableSlots(9, future);
    expect(r).toMatchObject({ available: false, slots: [], code: 'DOCTOR_NOT_VERIFIED' });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  test('médico verificado: usa el cálculo de la reserva (descuenta lo ya reservado)', async () => {
    db.DoctorProfile.findByPk.mockResolvedValue({ id: 9, isVerified: true });
    const spy = jest.spyOn(appointmentService, 'getAvailableSlots').mockResolvedValue({ available: true, slots: [{ start: '10:00', available: true }] });
    const r = await doctorProfileService.getAvailableSlots(9, future);
    expect(spy).toHaveBeenCalledWith(9, future);
    expect(r.slots).toEqual([{ start: '10:00', available: true }]);
    spy.mockRestore();
  });

  test('fecha inexistente, pasada o médico inexistente', async () => {
    await expect(doctorProfileService.getAvailableSlots(9, '2026-02-30')).rejects.toThrow('Fecha inválida');
    await expect(doctorProfileService.getAvailableSlots(9, '2020-01-01')).rejects.toThrow(/pasadas/);
    db.DoctorProfile.findByPk.mockResolvedValue(null);
    await expect(doctorProfileService.getAvailableSlots(9, future)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('cierre de la cola al reprogramar y cancelar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.sequelize.transaction.mockResolvedValue(mockTx);
    db.WaitingQueue.findAll.mockResolvedValue([]);
    jest.spyOn(appointmentService, '_refreshDoctorQueue').mockImplementation(() => {}); // sin socket en pruebas
  });

  const original = (over = {}) => ({
    id: 561, patientId: 3, doctorId: 2, doctorProfileId: 9, duration: 30, status: 'confirmed',
    canBeRescheduled: () => true, canBeCancelled: () => true,
    save: jest.fn().mockResolvedValue(true), reload: jest.fn(), ...over
  });

  test('reprogramar cierra la entrada de cola de la cita original en la misma transacción', async () => {
    const orig = original();
    const entry = { id: 'q1', doctorId: 2, position: 1, status: 'scheduled', save: jest.fn() };
    db.Appointment.findByPk.mockResolvedValue(orig);
    db.Appointment.findAll.mockResolvedValue([]);
    db.Appointment.create.mockResolvedValue({ id: 700, patientId: 3, doctorId: 2 });
    db.WaitingQueue.findOne.mockResolvedValue(entry);
    jest.spyOn(appointmentService, 'getAvailableSlots').mockResolvedValue({ available: true, slots: [{ start: '10:00', available: true }] });

    await appointmentService.rescheduleAppointment(561, '2099-03-10', '10:00', 'cambio');

    expect(orig.status).toBe('rescheduled');
    expect(entry.status).toBe('cancelled');
    expect(entry.save).toHaveBeenCalledWith({ transaction: mockTx });
    expect(db.Appointment.create.mock.calls[0][1]).toEqual({ transaction: mockTx });
    expect(mockTx.commit).toHaveBeenCalledTimes(1);
    expect(mockTx.rollback).not.toHaveBeenCalled();
  });

  describe('quién mueve la cita', () => {
    const notifications = require('../../../src/services/notificationService');
    const move = async (actor, orig = original()) => {
      db.Appointment.findByPk.mockResolvedValue(orig);
      db.Appointment.findAll.mockResolvedValue([]);
      db.Appointment.create.mockResolvedValue({ id: 700, patientId: 3, doctorId: 2, appointmentDate: '2099-03-10', appointmentTime: '10:00' });
      db.WaitingQueue.findOne.mockResolvedValue(null);
      jest.spyOn(appointmentService, 'getAvailableSlots').mockResolvedValue({ available: true, slots: [{ start: '10:00', available: true }] });
      const r = await appointmentService.rescheduleAppointment(561, '2099-03-10', '10:00', 'cirugía', actor);
      await new Promise(setImmediate);
      return r;
    };

    test('el consultorio: queda confirmada, con turno, y se avisa solo al paciente', async () => {
      await move({ id: 2, role: 'doctor' });
      expect(db.Appointment.create.mock.calls[0][0].status).toBe('confirmed');
      expect(db.WaitingQueue.addToQueueByAppointmentTime).toHaveBeenCalledWith(expect.objectContaining({ id: 700, appointmentTime: '10:00' }), 30, mockTx);
      expect(notifications.notifyLater).toHaveBeenCalledWith(3, expect.objectContaining({ type: 'appointment_moved' }));
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    test('el paciente: queda por confirmar y se avisa solo al médico', async () => {
      await move({ id: 3, role: 'patient' }, original({ appointmentDate: '2099-03-09', appointmentTime: '09:00' }));
      expect(db.Appointment.create.mock.calls[0][0].status).toBe('pending');
      expect(notifications.notify).toHaveBeenCalledWith(2, expect.objectContaining({ type: 'appointment_rescheduled' }));
      expect(notifications.notifyLater).not.toHaveBeenCalled();
    });

    test('otro médico no puede moverla', async () => {
      await expect(move({ id: 99, role: 'doctor' })).rejects.toMatchObject({ statusCode: 403 });
      expect(db.Appointment.create).not.toHaveBeenCalled();
    });

    test('si la consulta empezó mientras la movían, no se crea la nueva', async () => {
      const can = jest.fn().mockReturnValueOnce(true).mockReturnValue(false);
      await expect(move({ id: 2, role: 'doctor' }, original({ canBeRescheduled: can }))).rejects.toMatchObject({ statusCode: 409 });
      expect(db.Appointment.create).not.toHaveBeenCalled();
      expect(mockTx.rollback).toHaveBeenCalledTimes(1);
    });
  });

  test('si algo falla al reprogramar, todo se deshace', async () => {
    const orig = original({ save: jest.fn().mockRejectedValue(new Error('falla')) });
    db.Appointment.findByPk.mockResolvedValue(orig);
    db.Appointment.findAll.mockResolvedValue([]);
    db.Appointment.create.mockResolvedValue({ id: 700, patientId: 3, doctorId: 2 });
    jest.spyOn(appointmentService, 'getAvailableSlots').mockResolvedValue({ available: true, slots: [{ start: '10:00', available: true }] });

    await expect(appointmentService.rescheduleAppointment(561, '2099-03-10', '10:00')).rejects.toThrow('falla');
    expect(mockTx.rollback).toHaveBeenCalledTimes(1);
    expect(mockTx.commit).not.toHaveBeenCalled();
  });

  test('cancelar sigue sacando la cita de la cola', async () => {
    const orig = original();
    const entry = { id: 'q1', doctorId: 2, position: 1, status: 'waiting', save: jest.fn() };
    db.Appointment.findByPk.mockResolvedValue(orig);
    db.WaitingQueue.findOne.mockResolvedValue(entry);

    await appointmentService.cancelAppointment(561, 'patient', 'no puedo', { id: 3, role: 'patient' });

    expect(orig.status).toBe('cancelled_patient');
    expect(orig._statusNote).toMatchObject({ reason: 'no puedo', by: { role: 'patient', userId: 3 } });
    expect(entry.status).toBe('cancelled');
  });
});

describe('finalizar sin iniciar (DEF-12)', () => {
  test('una cita confirmada de un día futuro no se puede finalizar', async () => {
    jest.spyOn(appointmentService, '_assertDoctorOwnership').mockImplementation(() => {});
    db.Appointment.findByPk.mockResolvedValue({ id: 1, status: 'confirmed', appointmentDate: '2099-03-10' });
    await expect(appointmentService.completeAppointment(1, { id: 2, role: 'doctor' }))
      .rejects.toMatchObject({ statusCode: 400, code: 'APPOINTMENT_NOT_TODAY' });
  });
});
