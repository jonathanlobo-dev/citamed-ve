import { describe, it, expect } from 'vitest';
import { canBookAsPatient, isNotBooking } from './bookingAccess';

describe('bookingAccess', () => {
  it('agenda el visitante o el paciente, nadie más', () => {
    expect(canBookAsPatient(null)).toBe(true);
    expect(canBookAsPatient({ role: 'patient' })).toBe(true);
    ['doctor', 'admin', 'assistant', 'provider'].forEach((role) => expect(canBookAsPatient({ role })).toBe(false));
  });
  it('solo un false explícito cierra las citas', () => {
    expect(isNotBooking({ acceptsBookings: false })).toBe(true);
    expect(isNotBooking({})).toBe(false);
    expect(isNotBooking(null)).toBe(false);
  });
});
