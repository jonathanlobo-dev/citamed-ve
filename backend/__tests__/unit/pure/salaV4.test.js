// QA v4 (13/12): orden de la sala sin turnos repetidos (DEF-22), estado del médico (DEF-23),
// cita cancelada no se llama ni inicia (DEF-24) y mensaje claro con alguien ya llamado (DEF-29).
jest.mock('../../../src/config/logger', () => ({ logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../src/models', () => ({
  WaitingQueue: { findByPk: jest.fn(), findOne: jest.fn(), activeCallMessage: jest.fn() },
  Appointment: { findByPk: jest.fn() },
  User: {}, DoctorProfile: {}, DoctorAvailability: {}, PatientProfile: {}, Specialty: {}, Clinic: {}, ClinicLocation: {}, ClinicDoctor: {}, AvailabilityOverride: {},
  sequelize: { transaction: jest.fn(), literal: jest.fn((x) => x) }
}));
jest.mock('../../../src/config/socket', () => ({ getIO: jest.fn(() => ({ of: () => ({ to: () => ({ emit: jest.fn() }) }) })) }));
jest.mock('../../../src/services/notificationService', () => ({
  nameOf: jest.fn().mockResolvedValue('Paciente'), notify: jest.fn(), notifyLater: jest.fn(), whenText: jest.fn(() => 'hoy')
}));
jest.mock('../../../src/services/auditService', () => ({ log: jest.fn() }));

const { sortByRoomRule } = require('../../../src/utils/queueOrder');
const presence = require('../../../src/utils/doctorPresence');

describe('orden de la sala (DEF-22)', () => {
  test('en consulta, llamado, llegados por hora y luego no llegados, sin repetidos', () => {
    const q = [
      { id: 1, status: 'waiting', position: 1 },
      { id: 2, status: 'checked_in', position: 5 },
      { id: 3, status: 'called', position: 7 },
      { id: 4, status: 'checked_in', position: 3 },
      { id: 5, status: 'in_consultation', position: 2 },
      { id: 6, status: 'waiting', position: 1 } // posición repetida guardada
    ];
    expect(sortByRoomRule(q).map((e) => e.id)).toEqual([5, 3, 4, 2, 1, 6]);
  });
  test('no cambia el arreglo original', () => {
    const q = [{ id: 1, status: 'waiting', position: 2 }, { id: 2, status: 'waiting', position: 1 }];
    sortByRoomRule(q);
    expect(q[0].id).toBe(1);
  });
});

describe('estado de la sala del médico (DEF-23)', () => {
  beforeEach(() => presence._reset());
  test('cerrada, atendiendo y en pausa', () => {
    expect(presence.presenceOf(7)).toBe('closed');
    presence.setOnline(7);
    expect(presence.presenceOf('7')).toBe('attending');
    expect(presence.isOnline(7)).toBe(true);
    presence.setOffline(7);
    expect(presence.presenceOf(7)).toBe('paused');
    expect(presence.isOnline(7)).toBe(false);
  });
});

describe('llamar e iniciar (DEF-24, DEF-29)', () => {
  const db = require('../../../src/models');
  const wr = require('../../../src/services/waitingRoomService');
  db.WaitingQueue.activeCallMessage.mockResolvedValue('Ya llamaste a Ana. Inicia su consulta o márcalo como No asistió antes de llamar a otro.');

  beforeEach(() => { db.WaitingQueue.findOne.mockReset(); });

  test('no se llama a un paciente cuya cita fue cancelada', async () => {
    db.WaitingQueue.findByPk.mockResolvedValue({ id: 'e1', doctorId: 2, appointmentId: 9, status: 'cancelled' });
    db.Appointment.findByPk.mockResolvedValue({ id: 9, status: 'cancelled_patient' });
    await expect(wr.callSpecificPatient('e1', { id: 2, role: 'doctor' })).rejects.toMatchObject({ statusCode: 409, code: 'APPOINTMENT_NOT_ACTIVE' });
  });

  test('no se inicia una consulta de una cita cancelada aunque la entrada siga en la cola', async () => {
    db.WaitingQueue.findByPk.mockResolvedValue({ id: 'e1', doctorId: 2, appointmentId: 9, status: 'called' });
    db.Appointment.findByPk.mockResolvedValue({ id: 9, status: 'cancelled_patient' });
    await expect(wr.startConsultation('e1', { id: 2, role: 'doctor' })).rejects.toMatchObject({ code: 'APPOINTMENT_NOT_ACTIVE' });
  });

  test('con otro paciente ya llamado, explica por qué no llama', async () => {
    db.WaitingQueue.findByPk.mockResolvedValue({ id: 'e1', doctorId: 2, appointmentId: 9, status: 'waiting' });
    db.Appointment.findByPk.mockResolvedValue({ id: 9, status: 'confirmed' });
    db.WaitingQueue.findOne.mockResolvedValue({ id: 'e2', status: 'called', patientId: 4 });
    await expect(wr.callSpecificPatient('e1', { id: 2, role: 'doctor' })).rejects.toMatchObject({ statusCode: 409, code: 'PATIENT_ALREADY_CALLED', message: expect.stringMatching(/Ya llamaste a Ana/) });
  });
});
