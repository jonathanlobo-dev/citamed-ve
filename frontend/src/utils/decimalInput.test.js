import { describe, expect, it } from 'vitest';
import { splitVitals, toVitalInput } from './decimalInput';

describe('toVitalInput', () => {
  it('acepta coma y conserva el signo menos', () => {
    expect(toVitalInput('36,5')).toBe('36.5');
    expect(toVitalInput('-20')).toBe('-20');
    expect(toVitalInput('-')).toBe('-');
  });
});

describe('splitVitals', () => {
  it('omite el inválido sin guardado previo y guarda el resto', () => {
    const r = splitVitals({ systolic: '20', diastolic: '80', heartRate: '' });
    expect(r.vitalSigns).toEqual({ diastolic: '80', heartRate: '' });
    expect(Object.keys(r.errors)).toEqual(['systolic']);
  });

  it('conserva el valor ya guardado del signo inválido', () => {
    const r = splitVitals({ systolic: '-120', weightKg: '.' }, { systolic: 120, weightKg: 70 });
    expect(r.vitalSigns).toEqual({ systolic: 120, weightKg: 70 });
    expect(Object.keys(r.errors)).toEqual(['systolic', 'weightKg']);
  });
});
