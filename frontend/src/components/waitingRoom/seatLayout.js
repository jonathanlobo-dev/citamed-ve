/**
 * seatLayout.js - CitaMed
 * Calcula qué sillas pintar en el plano de la sala de espera (diseño de Nacho, 03/12).
 * La silla del paciente es su puesto en la fila: avanza hacia el consultorio a medida que pasan
 * los de adelante. Las sillas antes de la suya son las personas que le faltan; las de después,
 * las que vienen detrás. Se muestran 20 sillas; con más de 20 en cola se ven las 20 que
 * terminan en la suya (o las primeras 20 si su puesto está entre ellas).
 */

export const SEATS = 20;

export function buildSeats({ position, total }) {
  const mine = Number(position) > 0 ? Number(position) : 0;
  const inQueue = Math.max(Number(total) || 0, mine);
  const first = mine > SEATS ? mine - SEATS + 1 : 1;
  const seats = [];
  for (let n = first; n < first + SEATS; n += 1) {
    seats.push({
      number: n,
      label: String(n).padStart(2, '0'),
      state: n === mine ? 'mine' : n <= inQueue ? 'occupied' : 'free'
    });
  }
  return { seats, hiddenAhead: first - 1 };
}

/** Nombre corto para debajo de la silla propia: primer nombre, máximo 10 letras */
export function shortName(name) {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  return first.length > 10 ? `${first.slice(0, 9)}…` : first;
}
