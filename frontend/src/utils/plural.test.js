import { describe, it, expect } from 'vitest';
import { plural } from './plural';
describe('plural', () => {
  it('usa singular con 1 y plural con otros números', () => {
    expect(plural(1, 'cobro aprobado', 'cobros aprobados')).toBe('1 cobro aprobado');
    expect(plural(4, 'cobro aprobado', 'cobros aprobados')).toBe('4 cobros aprobados');
    expect(plural(0, 'egreso')).toBe('0 egresos');
  });
});
