import { describe, expect, it } from 'vitest';
import { isWatchingRoom } from './turnAlert';

describe('isWatchingRoom', () => {
  it('reconoce la misma sala aunque cambie el comienzo de la dirección', () => {
    expect(isWatchingRoom('/paciente/sala-espera/784', '/sala-espera/784')).toBe(true);
    expect(isWatchingRoom('https://app.citamedve.app/sala-espera/784?x=1', '/sala-espera/784')).toBe(true);
  });
  it('avisa en otra pantalla, en la sala de otra cita o si el aviso no trae dirección', () => {
    expect(isWatchingRoom('/sala-espera/784', '/dashboard')).toBe(false);
    expect(isWatchingRoom('/sala-espera/784', '/sala-espera/78')).toBe(false);
    expect(isWatchingRoom(null, '/sala-espera/784')).toBe(false);
    expect(isWatchingRoom(undefined, '/dashboard')).toBe(false);
  });
});
