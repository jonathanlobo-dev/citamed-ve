import { describe, it, expect } from 'vitest';
import { usesDoctorShell } from './doctorShell';

describe('usesDoctorShell', () => {
  it('pantallas del médico llevan el marco', () => {
    expect(usesDoctorShell('/medico/agenda', 'doctor')).toBe(true);
    expect(usesDoctorShell('/medico/perfil/editar', 'doctor')).toBe(true);
    expect(usesDoctorShell('/cuenta', 'doctor')).toBe(true);
  });
  it('la consulta es página completa', () => {
    expect(usesDoctorShell('/medico/consulta/nueva', 'doctor')).toBe(false);
  });
  it('la asistente y el paciente no', () => {
    expect(usesDoctorShell('/medico/agenda', 'assistant')).toBe(false);
    expect(usesDoctorShell('/cuenta', 'patient')).toBe(false);
    expect(usesDoctorShell('/directorio', 'doctor')).toBe(false);
  });
});
