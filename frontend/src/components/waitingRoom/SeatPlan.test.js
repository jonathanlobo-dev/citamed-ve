import { describe, it, expect } from 'vitest';
import { seatCount } from './SeatPlan';

describe('seatCount', () => {
  it('dibuja al menos 20 sillas', () => {
    expect(seatCount(1, 3)).toBe(20);
  });
  it('siempre cabe la silla del paciente, en filas de 5', () => {
    expect(seatCount(23, 10)).toBe(25);
    expect(seatCount(4, 31)).toBe(35);
  });
  it('no pasa de 60', () => {
    expect(seatCount(90, 90)).toBe(60);
  });
});
