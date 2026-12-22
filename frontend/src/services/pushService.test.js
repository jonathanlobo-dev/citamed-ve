import { describe, expect, it } from 'vitest';
import { agendaUrlOf, unblockSteps } from './pushService';

describe('avisos', () => {
  it('un aviso viejo de cita abre la agenda en su día', () => {
    const n = { url: '/medico/agenda', body: 'Ana pidió cita para el 14/12 a las 8:00 a. m.', createdAt: '2026-12-13T12:00:00Z' };
    expect(agendaUrlOf(n)).toBe('/medico/agenda?fecha=2026-12-14&canceladas=1');
    expect(agendaUrlOf({ ...n, body: 'Ana pidió cita para el 5/1 a las 8:00 a. m.' })).toContain('2027-01-05');
  });
  it('los demás enlaces no cambian', () => {
    expect(agendaUrlOf({ url: '/medico/agenda?fecha=2026-12-14', body: 'el 15/12 a las 8:00' })).toBe('/medico/agenda?fecha=2026-12-14');
    expect(agendaUrlOf({ url: '/mis-citas', body: 'el 15/12 a las 8:00' })).toBe('/mis-citas');
  });
  it('en iPhone manda a Ajustes', () => {
    expect(unblockSteps('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1)')[0]).toMatch(/Ajustes de tu iPhone/);
  });
});
