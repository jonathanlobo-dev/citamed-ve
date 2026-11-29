const { hasActiveBlock, withHasSchedule } = require('../../../src/utils/scheduleFlag');

describe('hasActiveBlock', () => {
  test('sin bloques es false', () => {
    expect(hasActiveBlock([])).toBe(false);
    expect(hasActiveBlock(undefined)).toBe(false);
    expect(hasActiveBlock(null)).toBe(false);
  });
  test('solo bloques inactivos es false', () => {
    expect(hasActiveBlock([{ isActive: false }, { isActive: false }])).toBe(false);
  });
  test('un bloque activo basta', () => {
    expect(hasActiveBlock([{ isActive: false }, { isActive: true }])).toBe(true);
    expect(hasActiveBlock([{ dayOfWeek: 1 }])).toBe(true);
  });
});

describe('withHasSchedule', () => {
  test('marca cada fila según el conjunto de ids', () => {
    const rows = [{ doctor_profile_id: 1 }, { doctor_profile_id: '2' }, { doctor_profile_id: 3 }];
    const out = withHasSchedule(rows, new Set([2]));
    expect(out.map((r) => r.hasSchedule)).toEqual([false, true, false]);
  });
  test('acepta un arreglo y no muta las filas', () => {
    const rows = [{ id: 5 }];
    const out = withHasSchedule(rows, [5], 'id');
    expect(out[0].hasSchedule).toBe(true);
    expect(rows[0].hasSchedule).toBeUndefined();
  });
  test('lista vacía', () => {
    expect(withHasSchedule([], new Set())).toEqual([]);
  });
});
