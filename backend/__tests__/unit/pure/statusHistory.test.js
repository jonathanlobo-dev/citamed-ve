const { Sequelize } = require('sequelize');
const { actorOf, appendStatusEntry } = require('../../../src/utils/statusHistory');

describe('historial de estados de la cita (DEF-12)', () => {
  test('actorOf toma rol e id del usuario, o solo el rol', () => {
    expect(actorOf({ id: 12, role: 'doctor' })).toEqual({ role: 'doctor', userId: 12 });
    expect(actorOf('patient')).toEqual({ role: 'patient', userId: null });
    expect(actorOf(null, 'system')).toEqual({ role: 'system', userId: null });
  });

  test('appendStatusEntry devuelve un arreglo NUEVO y no toca el anterior', () => {
    const before = [{ status: 'pending' }];
    const after = appendStatusEntry(before, {
      status: 'confirmed', previousStatus: 'pending', reason: 'ok', by: { role: 'doctor', userId: 1 }, at: new Date('2026-12-13T10:00:00Z')
    });
    expect(after).not.toBe(before);
    expect(before).toHaveLength(1);
    expect(after).toHaveLength(2);
    expect(after[1]).toEqual({
      status: 'confirmed', timestamp: '2026-12-13T10:00:00.000Z', reason: 'ok', previousStatus: 'pending', by: { role: 'doctor', userId: 1 }
    });
  });

  test('con historial vacío o inválido empieza uno nuevo', () => {
    expect(appendStatusEntry(null, { status: 'x' })).toHaveLength(1);
  });
});

describe('hook beforeUpdate del modelo Appointment', () => {
  const sequelize = new Sequelize('postgres://u:p@localhost:5432/x', { logging: false });
  const Appointment = require('../../../src/models/Appointment')(sequelize);

  const built = () => Appointment.build(
    { id: 1, status: 'confirmed', statusHistory: [{ status: 'pending', reason: 'Cita creada' }], appointmentTime: '09:00', duration: 30 },
    { isNewRecord: false, raw: true }
  );

  test('un cambio de estado agrega UNA entrada con estado anterior, motivo y quién', async () => {
    const apt = built();
    apt._statusNote = { reason: 'Consulta iniciada', by: { role: 'doctor', userId: 7 } };
    apt.status = 'in_progress';
    await Appointment.runHooks('beforeUpdate', apt, {});
    expect(apt.statusHistory).toHaveLength(2);
    expect(apt.statusHistory[1]).toMatchObject({ status: 'in_progress', previousStatus: 'confirmed', reason: 'Consulta iniciada', by: { role: 'doctor', userId: 7 } });
    // El campo quedó marcado como modificado: así sí se guarda en la base
    expect(apt.changed('statusHistory')).toBe(true);
  });

  test('sin cambio de estado no se agrega nada', async () => {
    const apt = built();
    apt.duration = 45;
    await Appointment.runHooks('beforeUpdate', apt, {});
    expect(apt.statusHistory).toHaveLength(1);
  });
});
