const { createShareKey, createQrKey, checkShareKey, DAYS } = require('../../../src/utils/shareKey');
const { verifyUrlFor } = require('../../../src/services/pdf/pdfLayout');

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

  describe('llave del QR impreso', () => {
    afterEach(() => { delete process.env.DOCUMENT_QR_SECRET; });

    test('no vence y solo abre su documento', () => {
      const key = createQrKey(CODE);
      expect(checkShareKey(CODE, key, NOW + 3650 * DAY)).toBe('ok');
      expect(checkShareKey('FFFFFFFFFFFFFFFF', key, NOW)).toBe('invalid');
      expect(checkShareKey(CODE, `Q.${'A'.repeat(22)}`, NOW)).toBe('invalid');
    });

    test('la firma de un enlace de 30 días no sirve como llave de QR', () => {
      expect(checkShareKey(CODE, `Q.${createShareKey(CODE, NOW).split('.')[1]}`, NOW)).toBe('invalid');
    });

    test('con clave propia, los QR sobreviven a un cambio de JWT_SECRET y los anteriores siguen abriendo', () => {
      const before = createQrKey(CODE);
      process.env.DOCUMENT_QR_SECRET = 'clave-de-qr';
      const after = createQrKey(CODE);
      expect(after).not.toBe(before);
      expect(checkShareKey(CODE, before, NOW)).toBe('ok');
      process.env.JWT_SECRET = 'otro-secreto';
      expect(checkShareKey(CODE, after, NOW)).toBe('ok');
      process.env.JWT_SECRET = 'secreto-de-prueba';
    });

    test('el enlace impreso lleva la llave después de #; un código que no es de documento va sin llave', () => {
      expect(verifyUrlFor(CODE)).toMatch(new RegExp(`/verificar/${CODE}#k=Q\\.[\\w-]{22}$`));
      expect(verifyUrlFor('PENDIENTE')).toMatch(/\/verificar\/PENDIENTE$/);
    });
  });
});
