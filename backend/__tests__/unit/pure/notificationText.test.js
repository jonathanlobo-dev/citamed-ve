const { whenText } = require('../../../src/utils/notificationText');

describe('whenText', () => {
  test('mañana y tarde en formato de Caracas', () => {
    expect(whenText('2026-12-09', '08:00:00')).toBe('9/12 a las 8:00 a. m.');
    expect(whenText('2026-12-09', '13:30')).toBe('9/12 a las 1:30 p. m.');
    expect(whenText('2026-01-05', '12:15')).toBe('5/1 a las 12:15 p. m.');
    expect(whenText('2026-01-05', '00:10')).toBe('5/1 a las 12:10 a. m.');
  });
  test('sin fecha devuelve solo la hora', () => {
    expect(whenText(null, '09:00')).toBe('9:00 a. m.');
  });
});
