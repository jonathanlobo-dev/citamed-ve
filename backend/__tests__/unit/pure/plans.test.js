const { computeAnnual, serializePlan, validatePlanUpdate } = require('../../../src/utils/plans');

describe('computeAnnual', () => {
  it('por defecto el año se paga como 10 meses', () => {
    expect(computeAnnual(20)).toEqual({ annualTotalUsd: 200, annualSavingsUsd: 40 });
    expect(computeAnnual(45, 10)).toEqual({ annualTotalUsd: 450, annualSavingsUsd: 90 });
  });
  it('acepta otros meses y precios con decimales', () => {
    expect(computeAnnual(19.99, 11)).toEqual({ annualTotalUsd: 219.89, annualSavingsUsd: 19.99 });
    expect(computeAnnual(30, 12)).toEqual({ annualTotalUsd: 360, annualSavingsUsd: 0 });
  });
  it('un plan gratis no tiene total ni ahorro', () => {
    expect(computeAnnual(0, 10)).toEqual({ annualTotalUsd: 0, annualSavingsUsd: 0 });
  });
});

describe('serializePlan', () => {
  it('convierte el decimal de texto y agrega total anual y ahorro', () => {
    const out = serializePlan({ id: 'basico', name: 'Básico', description: null, priceMonthlyUsd: '20.00', annualMonths: 10, features: ['a'], isPopular: false, active: true, sortOrder: 1 });
    expect(out).toMatchObject({ priceMonthlyUsd: 20, annualTotalUsd: 200, annualSavingsUsd: 40, description: '', features: ['a'] });
  });
});

describe('validatePlanUpdate', () => {
  it('acepta una edición válida y limpia los textos', () => {
    const { errors, values } = validatePlanUpdate({ name: ' Pro ', priceMonthlyUsd: '45', annualMonths: 10, features: [' A ', '', 'B'], isPopular: true, active: false, sortOrder: 2 });
    expect(errors).toEqual([]);
    expect(values).toEqual({ name: 'Pro', priceMonthlyUsd: 45, annualMonths: 10, features: ['A', 'B'], isPopular: true, active: false, sortOrder: 2 });
  });
  it('rechaza precio negativo o vacío', () => {
    expect(validatePlanUpdate({ priceMonthlyUsd: -1 }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ priceMonthlyUsd: '' }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ priceMonthlyUsd: 'abc' }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ priceMonthlyUsd: 0 }).errors).toEqual([]);
  });
  it('annualMonths solo de 1 a 12 enteros', () => {
    expect(validatePlanUpdate({ annualMonths: 0 }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ annualMonths: 13 }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ annualMonths: 10.5 }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ annualMonths: 1 }).errors).toEqual([]);
    expect(validatePlanUpdate({ annualMonths: 12 }).errors).toEqual([]);
  });
  it('rechaza nombre vacío, funciones que no son texto y booleanos raros', () => {
    expect(validatePlanUpdate({ name: '  ' }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ features: 'x' }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ features: [1] }).errors).toHaveLength(1);
    expect(validatePlanUpdate({ active: 'si' }).errors).toHaveLength(1);
  });
  it('solo devuelve los campos enviados', () => {
    expect(validatePlanUpdate({ active: true }).values).toEqual({ active: true });
  });
});
