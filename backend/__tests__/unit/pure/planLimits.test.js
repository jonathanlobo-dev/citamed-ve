const {
  PLAN_FEATURE_KEYS, INITIAL_LIMITS, DEFAULT_LIMITS, isPlanLimitsEnabled, pickValidLimits, normalizeLimits,
  effectiveLimits, limitsAllow, serializeDoctorPlan, canUseFeature, planRequiredBody, assistantLimitBody,
  aiQuotaMessage, validateLimitsInput
} = require('../../../src/utils/planAccess');
const { requirePlanFeature } = require('../../../src/middleware/planLimits');
const { validatePlanUpdate, serializePlan } = require('../../../src/utils/plans');

const BASICO = { id: 'basico', name: 'Básico', limits: INITIAL_LIMITS.basico };
const PRO = { id: 'pro', name: 'Pro', limits: INITIAL_LIMITS.pro };

describe('isPlanLimitsEnabled', () => {
  it('está apagada si la variable no existe o no es true', () => {
    expect(isPlanLimitsEnabled({})).toBe(false);
    expect(isPlanLimitsEnabled({ PLAN_LIMITS_ENABLED: 'false' })).toBe(false);
    expect(isPlanLimitsEnabled({ PLAN_LIMITS_ENABLED: '1' })).toBe(false);
  });
  it('se enciende solo con true', () => {
    expect(isPlanLimitsEnabled({ PLAN_LIMITS_ENABLED: 'true' })).toBe(true);
    expect(isPlanLimitsEnabled({ PLAN_LIMITS_ENABLED: 'TRUE' })).toBe(true);
  });
});

describe('límites efectivos', () => {
  it('los valores iniciales son los acordados', () => {
    expect(INITIAL_LIMITS.basico).toEqual({ aiActionsPerMonth: 30, maxAssistants: 0, hasReports: false, hasPublicTheme: false });
    expect(INITIAL_LIMITS.pro).toEqual({ aiActionsPerMonth: 200, maxAssistants: 2, hasReports: true, hasPublicTheme: true });
  });
  it('pickValidLimits descarta llaves desconocidas y valores inválidos', () => {
    expect(pickValidLimits({ aiActionsPerMonth: 50, x: 1, maxAssistants: -1, hasReports: 'si', hasPublicTheme: true }))
      .toEqual({ aiActionsPerMonth: 50, hasPublicTheme: true });
    expect(pickValidLimits(null)).toEqual({});
    expect(pickValidLimits([1])).toEqual({});
  });
  it('un plan sin límites o sin plan se comporta como Básico', () => {
    expect(normalizeLimits({})).toEqual(DEFAULT_LIMITS);
    expect(effectiveLimits(null, {})).toEqual(DEFAULT_LIMITS);
  });
  it('las excepciones del médico pisan al plan', () => {
    expect(effectiveLimits(BASICO, { aiActionsPerMonth: 100, hasReports: true }))
      .toEqual({ aiActionsPerMonth: 100, maxAssistants: 0, hasReports: true, hasPublicTheme: false });
    expect(effectiveLimits(PRO, { maxAssistants: 0 }).maxAssistants).toBe(0);
  });
  it('limitsAllow: asistente con maxAssistants > 0; reportes y estilo con su casilla', () => {
    for (const f of PLAN_FEATURE_KEYS) {
      expect(limitsAllow(effectiveLimits(BASICO), f)).toBe(false);
      expect(limitsAllow(effectiveLimits(PRO), f)).toBe(true);
    }
    expect(limitsAllow(effectiveLimits(null), 'otra')).toBe(false);
    expect(limitsAllow(null, 'reports')).toBe(false);
  });
  it('serializeDoctorPlan trata la falta de plan como Básico y entrega los límites efectivos', () => {
    expect(serializeDoctorPlan(null, {})).toEqual({ id: 'basico', name: 'Básico', limits: DEFAULT_LIMITS, overrides: {} });
    const out = serializeDoctorPlan(BASICO, { hasReports: true, malo: 1 });
    expect(out.limits.hasReports).toBe(true);
    expect(out.overrides).toEqual({ hasReports: true });
  });
});

describe('canUseFeature', () => {
  const lb = effectiveLimits(BASICO);
  const lp = effectiveLimits(PRO);
  it('apagado deja pasar a todos', () => {
    expect(canUseFeature({ enforced: false, role: 'doctor', limits: lb, feature: 'reports' })).toBe(true);
  });
  it('encendido bloquea al médico Básico y deja pasar al Pro', () => {
    expect(canUseFeature({ enforced: true, role: 'doctor', limits: lb, feature: 'reports' })).toBe(false);
    expect(canUseFeature({ enforced: true, role: 'doctor', limits: lp, feature: 'reports' })).toBe(true);
  });
  it('el admin nunca se bloquea', () => {
    expect(canUseFeature({ enforced: true, role: 'admin', limits: lb, feature: 'reports' })).toBe(true);
  });
});

describe('mensajes', () => {
  it('aiQuotaMessage menciona el tope del Pro solo si es mayor', () => {
    expect(aiQuotaMessage(30, 200)).toBe('Usaste tus 30 acciones de IA de este mes. En el plan Pro tienes 200.');
    expect(aiQuotaMessage(200, null)).toBe('Usaste tus 200 acciones de IA de este mes.');
    expect(aiQuotaMessage(200, 200)).toBe('Usaste tus 200 acciones de IA de este mes.');
  });
  it('assistantLimitBody', () => {
    expect(assistantLimitBody(1).message).toContain('1 asistente');
    expect(assistantLimitBody(2)).toMatchObject({ code: 'ASSISTANT_LIMIT_REACHED', feature: 'assistant' });
    expect(assistantLimitBody(2).message).toContain('hasta 2 asistentes');
  });
});

describe('requirePlanFeature', () => {
  const run = async (mw, user) => {
    const req = { user };
    const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    const next = jest.fn();
    await mw(req, res, next);
    return { res, next };
  };
  const lb = effectiveLimits(BASICO);
  const lp = effectiveLimits(PRO);

  it('rechaza una función desconocida (incluida la IA, que se limita por cuota) al armar la ruta', () => {
    expect(() => requirePlanFeature('nada')).toThrow();
    expect(() => requirePlanFeature('ai')).toThrow();
  });

  it('con la variable apagada no consulta nada y pasa', async () => {
    const loadLimits = jest.fn();
    const { next, res } = await run(requirePlanFeature('reports', { isEnabled: () => false, loadLimits }), { id: 1, role: 'doctor' });
    expect(next).toHaveBeenCalledWith();
    expect(res.statusCode).toBe(200);
    expect(loadLimits).not.toHaveBeenCalled();
  });

  it('encendida, el médico Básico recibe 403 PLAN_REQUIRED', async () => {
    const mw = requirePlanFeature('reports', { isEnabled: () => true, loadLimits: async () => lb });
    const { res, next } = await run(mw, { id: 5, role: 'doctor' });
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual(planRequiredBody('reports'));
    expect(res.body).toMatchObject({ code: 'PLAN_REQUIRED', feature: 'reports', message: 'Esta función es del plan Pro.' });
  });

  it('una excepción del médico le abre la función aunque su plan no la incluya', async () => {
    const mw = requirePlanFeature('reports', { isEnabled: () => true, loadLimits: async () => effectiveLimits(BASICO, { hasReports: true }) });
    const { next } = await run(mw, { id: 5, role: 'doctor' });
    expect(next).toHaveBeenCalledWith();
  });

  it('encendida, el médico Pro pasa', async () => {
    const mw = requirePlanFeature('assistant', { isEnabled: () => true, loadLimits: async () => lp });
    const { next } = await run(mw, { id: 5, role: 'doctor' });
    expect(next).toHaveBeenCalledWith();
  });

  it('la asistente (ya convertida en su médico) hereda el plan del médico', async () => {
    const loadLimits = jest.fn(async () => lb);
    const mw = requirePlanFeature('assistant', { isEnabled: () => true, loadLimits });
    const { res } = await run(mw, { id: 9, role: 'doctor', actingAssistantId: 33 });
    expect(loadLimits).toHaveBeenCalledWith(9);
    expect(res.statusCode).toBe(403);
  });

  it('el admin nunca se bloquea y no consulta plan', async () => {
    const loadLimits = jest.fn();
    const mw = requirePlanFeature('reports', { isEnabled: () => true, loadLimits });
    const { next } = await run(mw, { id: 1, role: 'admin' });
    expect(next).toHaveBeenCalledWith();
    expect(loadLimits).not.toHaveBeenCalled();
  });

  it('si falla la lectura del plan pasa el error al manejador', async () => {
    const boom = new Error('db');
    const mw = requirePlanFeature('reports', { isEnabled: () => true, loadLimits: async () => { throw boom; } });
    const { next } = await run(mw, { id: 5, role: 'doctor' });
    expect(next).toHaveBeenCalledWith(boom);
  });
});

describe('límites en la edición de planes y excepciones', () => {
  it('validateLimitsInput exige todas las llaves en un plan', () => {
    expect(validateLimitsInput({ aiActionsPerMonth: 10 }).errors.length).toBeGreaterThan(0);
    const ok = validateLimitsInput(INITIAL_LIMITS.pro);
    expect(ok.errors).toEqual([]);
    expect(ok.values).toEqual(INITIAL_LIMITS.pro);
  });
  it('rechaza números negativos, decimales, texto y llaves inventadas', () => {
    expect(validateLimitsInput({ ...INITIAL_LIMITS.pro, maxAssistants: -1 }).errors).toHaveLength(1);
    expect(validateLimitsInput({ ...INITIAL_LIMITS.pro, aiActionsPerMonth: 1.5 }).errors).toHaveLength(1);
    expect(validateLimitsInput({ ...INITIAL_LIMITS.pro, hasReports: 'si' }).errors).toHaveLength(1);
    expect(validateLimitsInput({ ...INITIAL_LIMITS.pro, magia: 1 }).errors).toHaveLength(1);
  });
  it('en excepciones (parcial) null quita la excepción y lo ausente no se toca', () => {
    const r = validateLimitsInput({ aiActionsPerMonth: 90, hasReports: null }, { partial: true });
    expect(r.errors).toEqual([]);
    expect(r.values).toEqual({ aiActionsPerMonth: 90 });
    expect(r.removed).toEqual(['hasReports']);
  });
  it('validatePlanUpdate acepta y rechaza limits; serializePlan los entrega completos', () => {
    expect(validatePlanUpdate({ limits: INITIAL_LIMITS.basico }).values.limits).toEqual(INITIAL_LIMITS.basico);
    expect(validatePlanUpdate({ limits: { aiActionsPerMonth: -5 } }).errors.length).toBeGreaterThan(0);
    const out = serializePlan({ id: 'pro', name: 'Pro', priceMonthlyUsd: '45', annualMonths: 10, features: [], limits: { aiActionsPerMonth: 7 }, sortOrder: 1 });
    expect(out.limits).toEqual({ ...DEFAULT_LIMITS, aiActionsPerMonth: 7 });
  });
});
