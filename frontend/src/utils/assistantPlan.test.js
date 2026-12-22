import { describe, it, expect } from 'vitest';
import { actingLink, planProbeUrl, isPlanBlock } from './assistantPlan';

const links = [
  { doctorId: 1, status: 'pending' },
  { doctorId: 2, status: 'active', canAgenda: true },
  { doctorId: 3, status: 'active', canPayments: true }
];

describe('assistantPlan', () => {
  it('usa el médico guardado o el primero activo', () => {
    expect(actingLink(links, '3').doctorId).toBe(3);
    expect(actingLink(links, '1').doctorId).toBe(2);
    expect(actingLink([], '1')).toBeNull();
  });
  it('pregunta con lo que sus permisos dejan ver', () => {
    expect(planProbeUrl(links[1])).toBe('/appointments/doctor/today');
    expect(planProbeUrl(links[2])).toBe('/payments/pending');
    expect(planProbeUrl({})).toBeNull();
  });
  it('solo el 403 del plan bloquea', () => {
    expect(isPlanBlock({ response: { status: 403, data: { code: 'PLAN_REQUIRED' } } })).toBe(true);
    expect(isPlanBlock({ response: { status: 403, data: { code: 'PERMISSION_DENIED' } } })).toBe(false);
    expect(isPlanBlock(new Error('red'))).toBe(false);
  });
});
