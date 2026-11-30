const { createShareKey, checkShareKey, DAYS } = require('../../../src/utils/shareKey');

const CODE = 'A1B2C3D4E5F60718';
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 30, 12);

describe('llave del enlace compartido', () => {
  const previous = process.env.JWT_SECRET;
  beforeAll(() => { process.env.JWT_SECRET = 'secreto-de-prueba'; });
  afterAll(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  test('abre durante los días prometidos y después vence', () => {
    const key = createShareKey(CODE, NOW);
    expect(checkShareKey(CODE, key, NOW)).toBe('ok');
    expect(checkShareKey(CODE, key, NOW + DAYS * DAY)).toBe('ok');
    expect(checkShareKey(CODE, key, NOW + (DAYS + 1) * DAY)).toBe('expired');
  });

  test('no sirve para otro documento ni se puede alargar el vencimiento', () => {
    const key = createShareKey(CODE, NOW);
    expect(checkShareKey('FFFFFFFFFFFFFFFF', key, NOW)).toBe('invalid');
    expect(checkShareKey(CODE, `zzzz.${key.split('.')[1]}`, NOW)).toBe('invalid');
  });

  test.each([[undefined], [null], [''], ['abc'], [{ a: 1 }], [['x']]])('rechaza %p', (key) => {
    expect(checkShareKey(CODE, key, NOW)).toBe('invalid');
  });

  test('sin código no hay llave', () => {
    expect(createShareKey(undefined)).toBeNull();
  });
});
