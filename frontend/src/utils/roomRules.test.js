import { describe, expect, it } from 'vitest';
import { arrivedBeforeCall, nextAction, tooEarlyToCall, canMarkNoShow, toMinutes as at } from './roomRules';

const p = (id, status, appointmentTime, extra = {}) => ({ id, status, appointmentTime, ...extra });

describe('reglas de la sala en pantalla (DEC-22)', () => {
  it('16 min antes no se llama, 15 min antes sí', () => {
    expect(tooEarlyToCall(p(1, 'waiting', '14:00:00'), at('13:44'))).toBe(true);
    expect(tooEarlyToCall(p(1, 'waiting', '14:00:00'), at('13:45'))).toBe(false);
  });
  it('el botón llama al que se puede y, si no hay, ofrece adelantar al primero', () => {
    const q = [p(1, 'waiting', '14:00:00'), p(2, 'checked_in', '16:00:00')];
    expect(nextAction(q, at('09:00'))).toMatchObject({ type: 'call', patient: { id: 2 } });
    expect(nextAction([q[0]], at('09:00'))).toMatchObject({ type: 'early', patient: { id: 1 } });
    expect(nextAction([{ ...q[0], earlyOffer: 'accepted' }], at('09:00')).type).toBe('call');
    expect(nextAction([], at('09:00')).type).toBe('none');
  });
  it('No asistió solo 10 min después de la hora', () => {
    expect(canMarkNoShow(p(1, 'waiting', '14:00:00'), at('14:09'))).toBe(false);
    expect(canMarkNoShow(p(1, 'waiting', '14:00:00'), at('14:10'))).toBe(true);
  });
});

describe('paciente llamado: ya estaba o viene en camino', () => {
  it('compara la hora de llegada con la del llamado', () => {
    expect(arrivedBeforeCall({ checkInTime: '2026-12-22T16:10:00Z', calledAt: '2026-12-22T16:12:00Z' })).toBe(true);
    expect(arrivedBeforeCall({ checkInTime: '2026-12-22T16:13:00Z', calledAt: '2026-12-22T16:12:00Z' })).toBe(false);
    expect(arrivedBeforeCall({ checkInTime: null, calledAt: '2026-12-22T16:12:00Z' })).toBe(false);
  });
});
