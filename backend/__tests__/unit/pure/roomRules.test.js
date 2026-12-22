// DEC-22 (22/12): horas para abrir la sala, llamar, iniciar y marcar "No asistió".
const r = require('../../../src/utils/roomRules');
const at = (t) => r.toMinutes(t);
const week = [{ dayOfWeek: 2, startTime: '08:00:00', endTime: '12:00:00', isActive: true },
  { dayOfWeek: 2, startTime: '14:00:00', endTime: '18:00:00', isActive: true }];
const entry = (status, extra = {}) => ({ status, metadata: {}, ...extra });
const apt = { appointmentTime: '14:00:00', appointmentType: 'first_consultation' };

describe('abrir la sala', () => {
  test('7:29 no, 7:30 sí, con horario desde las 8:00', () => {
    expect(r.openRule(week, 2, at('07:29'))).toMatchObject({ ok: false, opensAt: '8:00 am' });
    expect(r.openRule(week, 2, at('07:30')).ok).toBe(true);
    expect(r.openRule(week, 2, at('12:00')).ok).toBe(true);
  });
  test('entre bloques anuncia el siguiente', () => {
    expect(r.openRule(week, 2, at('13:00'))).toMatchObject({ ok: false, opensAt: '2:00 pm' });
  });
  test('día sin horario, horario inactivo y jornada terminada', () => {
    expect(r.openRule(week, 3, at('09:00')).message).toMatch(/no tienes horario/);
    expect(r.openRule([{ ...week[0], isActive: false }], 2, at('09:00')).ok).toBe(false);
    expect(r.openRule(week, 2, at('19:00')).message).toMatch(/ya terminó/);
  });
});

describe('llamar', () => {
  test('16 min antes no, 15 min antes sí', () => {
    expect(r.callBlock(entry('waiting'), apt, at('13:44'))).toMatchObject({ code: 'TOO_EARLY_TO_CALL' });
    expect(r.callBlock(entry('waiting'), apt, at('13:45'))).toBeNull();
  });
  test('a quien ya llegó siempre; en camino no cuenta como llegado', () => {
    expect(r.callBlock(entry('checked_in'), apt, at('06:00'))).toBeNull();
    expect(r.callBlock(entry('en_route'), apt, at('06:00'))).not.toBeNull();
  });
  test('solo un Sí a la oferta permite llamar antes', () => {
    const offer = (status) => entry('waiting', { metadata: { earlyOffer: { status } } });
    expect(r.callBlock(offer('accepted'), apt, at('09:00'))).toBeNull();
    ['pending', 'declined', 'expired'].forEach((s) => expect(r.callBlock(offer(s), apt, at('09:00'))).not.toBeNull());
  });
});

describe('iniciar y no asistió', () => {
  test('solo con el paciente presente, salvo a distancia', () => {
    expect(r.hasArrived(entry('called'), apt)).toBe(false);
    expect(r.hasArrived(entry('called', { checkInTime: new Date() }), apt)).toBe(true);
    expect(r.hasArrived(entry('checked_in'), apt)).toBe(true);
    expect(r.hasArrived(entry('waiting'), { appointmentType: 'telemedicine' })).toBe(true);
  });
  test('10 min después de lo último entre llamado y hora de la cita', () => {
    expect(r.noShowFrom('14:00:00', at('13:45'))).toBe(at('14:10'));
    expect(r.noShowFrom('14:00:00', at('14:20'))).toBe(at('14:30'));
    expect(r.noShowFrom('14:00:00')).toBe(at('14:10'));
  });
});
