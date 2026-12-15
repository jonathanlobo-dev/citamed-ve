import { describe, it, expect } from 'vitest';
import { nextAppointment } from './DashboardPaciente';
describe('nextAppointment', () => {
  const list = [
    { id: 1, status: 'confirmed', appointmentDate: '2026-12-20', appointmentTime: '09:00' },
    { id: 2, status: 'pending', appointmentDate: '2026-12-16', appointmentTime: '15:00' },
    { id: 3, status: 'cancelled_patient', appointmentDate: '2026-12-15', appointmentTime: '08:00' },
    { id: 4, status: 'confirmed', appointmentDate: '2026-12-10', appointmentTime: '08:00' },
  ];
  it('elige la cita activa más cercana desde hoy', () => {
    expect(nextAppointment(list, '2026-12-15').id).toBe(2);
  });
  it('sin citas activas devuelve null', () => {
    expect(nextAppointment([list[2]], '2026-12-15')).toBeNull();
  });
});
