import { describe, it, expect } from 'vitest';
import { isPastInCaracas, isExpiredRequest } from './appointmentLabels';

describe('cita pasada y solicitud vencida', () => {
  const now = new Date('2026-12-22T14:00:00Z'); // 10:00 en Caracas
  it('compara con la hora de Caracas', () => {
    expect(isPastInCaracas('2026-12-22', '09:59:00', now)).toBe(true);
    expect(isPastInCaracas('2026-12-22', '10:30', now)).toBe(false);
    expect(isPastInCaracas('2026-12-03', '9:00', now)).toBe(true);
    expect(isPastInCaracas('2026-12-22', null, now)).toBe(false);
    expect(isPastInCaracas('', '10:00', now)).toBe(false);
  });
  it('distingue la solicitud vencida por su motivo guardado', () => {
    const reason = 'El consultorio no aceptó la solicitud en 24 horas. Puedes pedir otro horario.';
    expect(isExpiredRequest({ status: 'cancelled_doctor', cancellationReason: reason })).toBe(true);
    expect(isExpiredRequest({ status: 'cancelled_doctor', cancellationReason: 'No puedo' })).toBe(false);
    expect(isExpiredRequest({ status: 'confirmed', cancellationReason: reason })).toBe(false);
  });
});
