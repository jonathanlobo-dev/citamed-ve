const { vesEquivalent } = require('../../../src/utils/vesEquivalent');

describe('vesEquivalent', () => {
  test('un pago en bolívares usa el monto que se cobró', () => {
    expect(vesEquivalent({ amountUsd: 30, amountVes: 28453.91, exchangeRate: 900 })).toBe(28453.91);
  });
  test('un pago en dólares se convierte con la tasa guardada en el pago', () => {
    expect(vesEquivalent({ amountUsd: 30, amountVes: null, exchangeRate: 948.4638 })).toBe(28453.91);
  });
  test('sin tasa o sin datos no suma nada', () => {
    expect(vesEquivalent({ amountUsd: 30 })).toBe(0);
    expect(vesEquivalent(null)).toBe(0);
  });
});
