import { describe, test, expect } from 'vitest';
import { effectiveStatus, getVerificationSteps, getSacsStep, canRequestVerification } from './verificationSteps';

describe('effectiveStatus', () => {
  test('unverified con solicitud activa es pending', () => {
    expect(effectiveStatus({ status: 'unverified', activeRequest: { id: 1 } })).toBe('pending');
  });
  test('unverified sin solicitud sigue igual', () => {
    expect(effectiveStatus({ status: 'unverified', activeRequest: null })).toBe('unverified');
    expect(effectiveStatus(null)).toBe('unverified');
  });
});

describe('getSacsStep', () => {
  test('match', () => expect(getSacsStep('match')).toMatchObject({ state: 'done', text: 'Coincide con el SACS' }));
  test.each(['name_mismatch', 'not_doctor', 'not_found', 'invalid'])('%s no confirmado', (s) => {
    expect(getSacsStep(s).state).toBe('warning');
    expect(getSacsStep(s).text).toMatch(/No pudimos confirmarlo/);
  });
  test.each(['unavailable', undefined, null])('%s queda pendiente', (s) => {
    expect(getSacsStep(s)).toMatchObject({ state: 'waiting' });
  });
});

describe('getVerificationSteps', () => {
  test('en revisión con SACS coincidente', () => {
    const steps = getVerificationSteps({ status: 'pending', sacs: { status: 'match' } });
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'current']);
  });
  test('rechazado muestra el motivo', () => {
    const steps = getVerificationSteps({ status: 'rejected', rejectionReason: 'Datos ilegibles' });
    expect(steps[2]).toMatchObject({ state: 'error', text: 'Rechazado: Datos ilegibles' });
  });
  test('aprobado', () => {
    expect(getVerificationSteps({ status: 'approved', isVerified: true })[2].state).toBe('done');
  });
  test('no se expone nombre del SACS', () => {
    const steps = getVerificationSteps({ status: 'pending', sacs: { status: 'name_mismatch', name: 'OTRA PERSONA' } });
    expect(JSON.stringify(steps)).not.toMatch(/OTRA PERSONA/);
  });
});

describe('canRequestVerification', () => {
  test('con solicitud activa no', () => {
    expect(canRequestVerification({ canSubmitVerification: true, activeRequest: { id: 1 } })).toBe(false);
  });
  test('sin solicitud y permitido sí', () => {
    expect(canRequestVerification({ canSubmitVerification: true, activeRequest: null })).toBe(true);
  });
});

describe('pasos con la cédula del médico', () => {
  test('cédula distinta: se piden documentos', async () => {
    const { getSacsStep } = await import('./verificationSteps');
    expect(getSacsStep('cedula_mismatch').state).toBe('warning');
  });
  test('cédula igual con otro apellido: en revisión del equipo, sin pedir documentos', async () => {
    const { getSacsStep } = await import('./verificationSteps');
    expect(getSacsStep('cedula_review').state).toBe('current');
  });
});

describe('médico ya aprobado', () => {
  test('el SACS sin confirmar no sale como aviso si el equipo ya lo aprobó', () => {
    const steps = getVerificationSteps({ status: 'approved', isVerified: true, sacs: { status: 'not_found' } });
    expect(steps.every((s) => s.state === 'done')).toBe(true);
  });
  test('sin aprobar, el aviso del SACS se mantiene', () => {
    const steps = getVerificationSteps({ status: 'pending', sacs: { status: 'not_found' } });
    expect(steps[1].state).toBe('warning');
  });
});
