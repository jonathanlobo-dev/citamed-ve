import { describe, it, expect } from 'vitest';
import { doctorTitle, genderOf, titleChoice } from './doctorTitle';
describe('doctorTitle', () => {
  it('usa lo que eligió el médico y Dr(a). si no eligió', () => {
    expect(doctorTitle('femenino')).toBe('Dra.');
    expect(doctorTitle('masculino')).toBe('Dr.');
    expect(doctorTitle('prefiero_no_decir')).toBe('Dr(a).');
    expect(doctorTitle(undefined)).toBe('Dr(a).');
  });
  it('lee el género del usuario anidado', () => {
    expect(genderOf({ user: { gender: 'femenino' } })).toBe('femenino');
    expect(titleChoice('femenino')).toBe('dra');
    expect(titleChoice(null)).toBe('');
  });
});
