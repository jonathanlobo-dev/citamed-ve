const { hasPassed } = require('../../../src/utils/appointmentPast');
const { scoreProfile } = require('../../../src/utils/profileCompleteness');

// 14:00 UTC = 10:00 en Caracas
const now = new Date('2026-12-22T14:00:00Z');

describe('hasPassed', () => {
  test('compara en hora de Caracas', () => {
    expect(hasPassed('2026-12-22', '09:59:00', now)).toBe(true);
    expect(hasPassed('2026-12-22', '10:00:00', now)).toBe(false);
    expect(hasPassed('2026-12-22', '13:00', now)).toBe(false);
    expect(hasPassed('2026-12-21', '23:00', now)).toBe(true);
    expect(hasPassed('2026-12-23', '00:00', now)).toBe(false);
  });
});

describe('scoreProfile', () => {
  test('lo que falta y el porcentaje suman 100', () => {
    const empty = scoreProfile({});
    expect(empty.percentage).toBe(0);
    expect(empty.missingItems.reduce((s, i) => s + i.gain, 0)).toBe(100);
    const partial = scoreProfile({ bio: true, specialty: true });
    expect(partial.percentage).toBe(30);
    expect(partial.missing).toHaveLength(partial.missingItems.length);
  });
});
