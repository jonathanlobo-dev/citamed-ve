import { describe, it, expect } from 'vitest';
import { featureAllowed, resolveLimits, UNLIMITED_LIMITS, isPlanRequiredError } from './planLimits';
import { limitsToForm, formToLimits } from './planLimitFields';

const basico = { id: 'basico', limits: { aiActionsPerMonth: 30, maxAssistants: 0, hasReports: false, hasPublicTheme: false } };
const pro = { id: 'pro', limits: { aiActionsPerMonth: 200, maxAssistants: 2, hasReports: true, hasPublicTheme: true } };

describe('resolveLimits', () => {
  it('con el interruptor apagado todo está permitido', () => {
    const l = resolveLimits({ enabled: false, plan: basico });
    expect(l).toBe(UNLIMITED_LIMITS);
    for (const f of ['assistant', 'reports', 'publicTheme']) expect(featureAllowed(l, f)).toBe(true);
  });
  it('si no se pudo leer el plan no se oculta nada (el servidor decide)', () => {
    expect(resolveLimits({ enabled: true, plan: null, failed: true })).toBe(UNLIMITED_LIMITS);
  });
  it('en Básico se ocultan asistente, reportes y estilo', () => {
    const l = resolveLimits({ enabled: true, plan: basico });
    for (const f of ['assistant', 'reports', 'publicTheme']) expect(featureAllowed(l, f)).toBe(false);
  });
  it('en Pro todo está permitido', () => {
    const l = resolveLimits({ enabled: true, plan: pro });
    for (const f of ['assistant', 'reports', 'publicTheme']) expect(featureAllowed(l, f)).toBe(true);
  });
  it('maxAssistants en 0 oculta Mi asistente aunque el plan sea Pro con excepción', () => {
    expect(featureAllowed({ ...pro.limits, maxAssistants: 0 }, 'assistant')).toBe(false);
  });
});

describe('isPlanRequiredError', () => {
  it('reconoce el 403 PLAN_REQUIRED del servidor', () => {
    expect(isPlanRequiredError({ response: { status: 403, data: { code: 'PLAN_REQUIRED' } } })).toBe(true);
    expect(isPlanRequiredError({ response: { status: 403, data: { code: 'OTRO' } } })).toBe(false);
    expect(isPlanRequiredError(null)).toBe(false);
  });
});

describe('formulario de límites', () => {
  it('ida y vuelta', () => {
    expect(formToLimits(limitsToForm(pro.limits)).limits).toEqual(pro.limits);
  });
  it('rechaza vacíos, negativos y decimales', () => {
    expect(formToLimits({ ...limitsToForm(pro.limits), aiActionsPerMonth: '' }).error).toBeTruthy();
    expect(formToLimits({ ...limitsToForm(pro.limits), maxAssistants: '-1' }).error).toBeTruthy();
    expect(formToLimits({ ...limitsToForm(pro.limits), aiActionsPerMonth: '1.5' }).error).toBeTruthy();
  });
});
