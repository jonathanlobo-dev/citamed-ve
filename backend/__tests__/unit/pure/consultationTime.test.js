const { dayOfWeekOf, pickSlotMinutes, DEFAULT_CONSULTATION_MINUTES } = require('../../../src/utils/consultationTime');

describe('duración de consulta inicial para estimar esperas (DEF-16)', () => {
  const lunes15 = { dayOfWeek: 1, slotDuration: 15, isActive: true };
  const martes45 = { dayOfWeek: 2, slotDuration: 45, isActive: true };

  test('usa la duración del día consultado', () => {
    expect(pickSlotMinutes([lunes15, martes45], 2)).toBe(45);
    expect(pickSlotMinutes([lunes15, martes45], 1)).toBe(15);
  });

  test('si ese día no atiende, usa la de otro día activo', () => {
    expect(pickSlotMinutes([lunes15], 5)).toBe(15);
  });

  test('ignora horarios inactivos y sin duración; sin nada usa 20', () => {
    expect(pickSlotMinutes([{ dayOfWeek: 1, slotDuration: 15, isActive: false }], 1)).toBe(DEFAULT_CONSULTATION_MINUTES);
    expect(pickSlotMinutes([], 1)).toBe(20);
    expect(pickSlotMinutes(null, 1)).toBe(20);
  });

  test('día de la semana de una fecha sin desfase de zona horaria', () => {
    expect(dayOfWeekOf('2026-12-13')).toBe(0); // domingo
    expect(dayOfWeekOf('2026-12-14')).toBe(1); // lunes
    expect(dayOfWeekOf('basura')).toBeNull();
  });
});
