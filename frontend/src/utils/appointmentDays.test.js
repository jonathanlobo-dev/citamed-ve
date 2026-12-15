import { describe, it, expect } from 'vitest';
import { addDaysYmd, longDayYmd } from './appointmentLabels';
describe('fechas sin hora', () => {
  it('suma días cruzando meses y años', () => {
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysYmd('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('escribe el día largo sin correrse', () => {
    expect(longDayYmd('2026-12-15')).toBe('martes 15 de diciembre');
  });
});
