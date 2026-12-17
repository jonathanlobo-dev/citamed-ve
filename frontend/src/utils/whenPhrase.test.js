import { describe, it, expect } from 'vitest';
import { whenPhrase } from './appointmentLabels';
describe('whenPhrase', () => {
  it('dice hoy, mañana, el día de la semana o la fecha', () => {
    expect(whenPhrase('2026-12-16', '2026-12-16')).toBe('hoy');
    expect(whenPhrase('2026-12-17', '2026-12-16')).toBe('mañana');
    expect(whenPhrase('2026-12-18', '2026-12-16')).toBe('el viernes');
    expect(whenPhrase('2026-12-31', '2026-12-16')).toBe('el 31 de diciembre');
  });
});
