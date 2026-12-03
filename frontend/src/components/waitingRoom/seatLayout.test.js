import { describe, it, expect } from 'vitest';
import { buildSeats, shortName, SEATS } from './seatLayout';

describe('plano de sillas', () => {
  it('pinta ocupadas las de adelante y detrás, la propia y libres el resto', () => {
    const { seats, hiddenAhead } = buildSeats({ position: 4, total: 6 });
    expect(seats).toHaveLength(SEATS);
    expect(hiddenAhead).toBe(0);
    expect(seats.slice(0, 7).map((s) => s.state)).toEqual(['occupied', 'occupied', 'occupied', 'mine', 'occupied', 'occupied', 'free']);
    expect(seats[3].label).toBe('04');
  });

  it('la silla avanza cuando pasan los de adelante', () => {
    expect(buildSeats({ position: 1, total: 3 }).seats[0].state).toBe('mine');
  });

  it('con más de 20 en cola muestra las 20 que terminan en la propia', () => {
    const { seats, hiddenAhead } = buildSeats({ position: 25, total: 30 });
    expect(hiddenAhead).toBe(5);
    expect(seats[0].number).toBe(6);
    expect(seats[SEATS - 1].state).toBe('mine');
  });

  it('sin puesto no marca silla propia', () => {
    expect(buildSeats({ position: 0, total: 2 }).seats.some((s) => s.state === 'mine')).toBe(false);
  });

  it('acorta el nombre', () => {
    expect(shortName('Rosa María Prueba')).toBe('Rosa');
    expect(shortName('Maximiliano')).toBe('Maximilia…');
  });
});
