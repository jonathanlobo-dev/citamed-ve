import { describe, test, expect } from 'vitest';
import { noDiagnosisText, NO_DIAGNOSIS_OPTIONS } from './noDiagnosis';

describe('finalizar sin diagnóstico', () => {
  test('control sano queda con su código CIE-10', () => {
    expect(noDiagnosisText('healthy')).toContain('Z00.0');
  });
  test('en estudio y otro motivo exigen el detalle', () => {
    expect(noDiagnosisText('presumptive', '  ')).toBeNull();
    expect(noDiagnosisText('other')).toBeNull();
    expect(noDiagnosisText('presumptive', 'descartar migraña')).toBe('Sin diagnóstico definitivo. En estudio: descartar migraña');
    expect(noDiagnosisText('other', 'no completó la evaluación')).toBe('Sin diagnóstico definitivo: no completó la evaluación');
  });
  test('sin opción no hay texto', () => expect(noDiagnosisText(undefined, 'x')).toBeNull());
  test('tres opciones', () => expect(NO_DIAGNOSIS_OPTIONS.map((o) => o.id)).toEqual(['healthy', 'presumptive', 'other']));
});
