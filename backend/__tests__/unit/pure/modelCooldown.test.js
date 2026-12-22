const { createModelCooldown, COOLDOWN_MS } = require('../../../src/utils/modelCooldown');

const a = { provider: 'gemini', model: 'a' };
const b = { provider: 'gemini', model: 'b' };

describe('modelCooldown', () => {
  test('un modelo que se cuelga pasa al final y vuelve a los 10 minutos', () => {
    const c = createModelCooldown();
    c.failed(a, 'AI_TIMEOUT', 1000);
    expect(c.order([a, b], 2000)).toEqual([b, a]);
    expect(c.order([a, b], 1000 + COOLDOWN_MS)).toEqual([a, b]);
  });
  test('un error de contenido no lo mueve y un acierto lo devuelve a su lugar', () => {
    const c = createModelCooldown();
    c.failed(a, 'HTTP_502', 1000);
    expect(c.order([a, b], 2000)).toEqual([a, b]);
    c.failed(a, 'HTTP_503', 1000);
    c.succeeded(a);
    expect(c.order([a, b], 2000)).toEqual([a, b]);
  });
});
