const s = require('../../../src/utils/subscriptionState');

const D = (iso) => new Date(iso);
const trialSub = (start = '2026-01-01T12:00:00Z') => ({ ...s.trialDates(D(start)), planId: null, currentPeriodEnd: null, graceStartedAt: null, graceForEnd: null });

describe('interruptor', () => {
  test('apagado por defecto y con valores distintos de true', () => {
    expect(s.isSubscriptionsEnabled({})).toBe(false);
    expect(s.isSubscriptionsEnabled({ SUBSCRIPTIONS_ENABLED: 'false' })).toBe(false);
    expect(s.isSubscriptionsEnabled({ SUBSCRIPTIONS_ENABLED: 'TRUE' })).toBe(true);
  });
  test('apagado: assertCanReceiveAppointments no consulta ninguna tabla', async () => {
    delete process.env.SUBSCRIPTIONS_ENABLED;
    const db = require('../../../src/models');
    const spy = jest.spyOn(db.DoctorSubscription, 'findOne');
    const service = require('../../../src/services/subscriptionService');
    await expect(service.assertCanReceiveAppointments(5)).resolves.toBeUndefined();
    expect((await service.getState(5)).state).toBe('legacy');
    expect(await service.planOverrideFor(5)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('estado', () => {
  test('sin fila es legacy con acceso completo', () => {
    const r = s.computeSubscriptionState(null);
    expect(r).toMatchObject({ state: 'legacy', canReceiveAppointments: true, daysLeft: null, endsAt: null });
  });
  test('prueba de 15 días con plan Pro', () => {
    const sub = trialSub();
    expect(s.computeSubscriptionState(sub, { now: D('2026-01-01T12:00:00Z') })).toMatchObject({ state: 'trial', daysLeft: 15, planId: 'pro' });
    const r = s.computeSubscriptionState(sub, { now: D('2026-01-14T00:00:00Z') });
    expect(r.state).toBe('trial');
    expect(r.daysLeft).toBe(3);
  });
  test('vencida sin pago: expired y no recibe citas', () => {
    const r = s.computeSubscriptionState(trialSub(), { now: D('2026-01-16T12:00:01Z') });
    expect(r).toMatchObject({ state: 'expired', canReceiveAppointments: false, daysLeft: 0, planId: 'basico' });
  });
  test('pago aprobado: active con el plan pagado', () => {
    const sub = { ...trialSub(), planId: 'basico', currentPeriodEnd: D('2026-02-16T12:00:00Z') };
    const r = s.computeSubscriptionState(sub, { now: D('2026-01-20T12:00:00Z') });
    expect(r).toMatchObject({ state: 'active', planId: 'basico', canReceiveAppointments: true });
  });
  test('pagó durante la prueba: sigue en trial con Pro hasta el final de la prueba', () => {
    const sub = { ...trialSub(), planId: 'basico', currentPeriodEnd: D('2026-02-16T12:00:00Z') };
    expect(s.computeSubscriptionState(sub, { now: D('2026-01-05T12:00:00Z') })).toMatchObject({ state: 'trial', planId: 'pro' });
  });
  test('in_review: pago pendiente, venció y dentro de la gracia', () => {
    const sub = { ...trialSub(), ...s.graceOnReport(trialSub(), D('2026-01-17T12:00:00Z')) };
    const r = s.computeSubscriptionState(sub, { now: D('2026-01-20T12:00:00Z'), hasPendingPayment: true });
    expect(r).toMatchObject({ state: 'in_review', canReceiveAppointments: true });
    expect(s.computeSubscriptionState(sub, { now: D('2026-01-23T12:00:00Z'), hasPendingPayment: true }).state).toBe('expired');
  });
  test('in_review exige pago pendiente (rechazado = expired)', () => {
    const sub = { ...trialSub(), ...s.graceOnReport(trialSub(), D('2026-01-17T12:00:00Z')) };
    expect(s.computeSubscriptionState(sub, { now: D('2026-01-18T12:00:00Z'), hasPendingPayment: false }).state).toBe('expired');
  });
  test('reporte hecho antes de vencer: la gracia cuenta desde el vencimiento', () => {
    const sub = { ...trialSub(), ...s.graceOnReport(trialSub(), D('2026-01-10T12:00:00Z')) };
    expect(s.computeSubscriptionState(sub, { now: D('2026-01-20T12:00:00Z'), hasPendingPayment: true }).state).toBe('in_review');
  });
});

describe('gracia única por vencimiento', () => {
  test('un segundo reporte para el mismo vencimiento no cambia nada', () => {
    const first = s.graceOnReport(trialSub(), D('2026-01-17T12:00:00Z'));
    expect(first).not.toBeNull();
    expect(s.graceOnReport({ ...trialSub(), ...first }, D('2026-01-19T12:00:00Z'))).toBeNull();
  });
  test('un reporte repetido no extiende la gracia: pasados 5 días queda expired', () => {
    const first = s.graceOnReport(trialSub(), D('2026-01-17T12:00:00Z'));
    const sub = { ...trialSub(), ...first };
    expect(s.computeSubscriptionState(sub, { now: D('2026-01-23T00:00:00Z'), hasPendingPayment: true }).state).toBe('expired');
  });
  test('un vencimiento nuevo (tras pagar) permite otra gracia', () => {
    const first = s.graceOnReport(trialSub(), D('2026-01-17T12:00:00Z'));
    const renewed = { ...trialSub(), ...first, currentPeriodEnd: D('2026-02-16T12:00:00Z') };
    const second = s.graceOnReport(renewed, D('2026-02-20T12:00:00Z'));
    expect(second).not.toBeNull();
    expect(second.graceForEnd.getTime()).toBe(D('2026-02-16T12:00:00Z').getTime());
  });
});

describe('períodos', () => {
  test('en prueba empieza al terminar la prueba (no pierde días)', () => {
    const p = s.computePeriod(trialSub(), 'monthly', D('2026-01-05T12:00:00Z'));
    expect(p.periodStart.toISOString()).toBe('2026-01-16T12:00:00.000Z');
    expect(p.periodEnd.toISOString()).toBe('2026-02-16T12:00:00.000Z');
  });
  test('con un período vigente empieza al terminar ese', () => {
    const sub = { ...trialSub(), currentPeriodEnd: D('2026-02-16T12:00:00Z') };
    const p = s.computePeriod(sub, 'annual', D('2026-02-01T00:00:00Z'));
    expect(p.periodStart.toISOString()).toBe('2026-02-16T12:00:00.000Z');
    expect(p.periodEnd.toISOString()).toBe('2027-02-16T12:00:00.000Z');
  });
  test('vencido empieza hoy', () => {
    const p = s.computePeriod(trialSub(), 'monthly', D('2026-03-10T08:00:00Z'));
    expect(p.periodStart.toISOString()).toBe('2026-03-10T08:00:00.000Z');
    expect(p.periodEnd.toISOString()).toBe('2026-04-10T08:00:00.000Z');
  });
  test('fin de mes no desborda', () => {
    expect(s.addMonths(D('2026-01-31T00:00:00Z'), 1).toISOString()).toBe('2026-02-28T00:00:00.000Z');
  });
  test('ciclo inválido lanza', () => {
    expect(() => s.computePeriod(trialSub(), 'semanal')).toThrow();
  });
});

describe('monto esperado (lo calcula el servidor desde plans)', () => {
  const pro = { priceMonthlyUsd: '20.00', annualMonths: 10 };
  test('mensual y anual', () => {
    expect(s.expectedAmountUsd(pro, 'monthly')).toBe(20);
    expect(s.expectedAmountUsd(pro, 'annual')).toBe(200);
  });
  test('plan o ciclo inválido', () => {
    expect(s.expectedAmountUsd(null, 'monthly')).toBeNull();
    expect(s.expectedAmountUsd(pro, 'x')).toBeNull();
  });
});

describe('validación del reporte', () => {
  const ok = { planId: 'pro', billingCycle: 'monthly', method: 'zelle', reference: 'ABC123', paidAt: '2026-01-10', amount: 20 };
  const now = D('2026-01-12T00:00:00Z');
  test('válido', () => expect(s.validatePaymentReport(ok, now).errors).toEqual([]));
  test('ignora un monto esperado que mande el cliente', () => {
    expect(s.validatePaymentReport({ ...ok, expectedAmountUsd: 1 }, now).values.expectedAmountUsd).toBeUndefined();
  });
  test.each([
    [{ planId: 'gratis' }], [{ billingCycle: 'x' }], [{ method: 'efectivo' }], [{ reference: '1' }],
    [{ paidAt: '2026-13-40' }], [{ paidAt: '2026-03-01' }], [{ amount: -5 }], [{ amount: 'a' }]
  ])('rechaza %j', (patch) => {
    expect(s.validatePaymentReport({ ...ok, ...patch }, now).errors.length).toBeGreaterThan(0);
  });
});

describe('avisos sin repetir', () => {
  const end = D('2026-01-16T12:00:00Z');
  test('etapas', () => {
    expect([s.reminderStage(10), s.reminderStage(5), s.reminderStage(4), s.reminderStage(3), s.reminderStage(2), s.reminderStage(1), s.reminderStage(0, true)])
      .toEqual([null, 5, 5, 3, 3, 1, 0]);
  });
  test('no repite la misma etapa ni retrocede, y reinicia con otro vencimiento', () => {
    const m = s.reminderMarker(end, 3);
    expect(s.shouldSendReminder(null, end, 5)).toBe(true);
    expect(s.shouldSendReminder(m, end, 3)).toBe(false);
    expect(s.shouldSendReminder(m, end, 5)).toBe(false);
    expect(s.shouldSendReminder(m, end, 1)).toBe(true);
    expect(s.shouldSendReminder(m, D('2026-02-16T12:00:00Z'), 5)).toBe(true);
  });
});

describe('límites en prueba (doctorPlanService)', () => {
  const PRO = { id: 'pro', name: 'Pro', limits: { aiActionsPerMonth: 200, maxAssistants: 2, hasReports: true, hasPublicTheme: true } };
  const BASICO = { id: 'basico', name: 'Básico', limits: { aiActionsPerMonth: 30, maxAssistants: 0, hasReports: false, hasPublicTheme: false } };

  function load(override) {
    jest.resetModules();
    jest.doMock('../../../src/models', () => ({
      DoctorProfile: { findOne: async () => ({ planId: 'basico', planOverrides: {} }) },
      Plan: { findByPk: async (id) => ({ pro: PRO, basico: BASICO }[id] || null) }
    }));
    jest.doMock('../../../src/services/subscriptionService', () => ({ planOverrideFor: async () => override }));
    return require('../../../src/services/doctorPlanService');
  }
  afterEach(() => { jest.dontMock('../../../src/models'); jest.dontMock('../../../src/services/subscriptionService'); jest.resetModules(); });

  test('en prueba rigen los límites de Pro aunque el perfil diga Básico', async () => {
    const svc = load('pro');
    expect((await svc.getEffectiveLimits(1)).maxAssistants).toBe(2);
  });
  test('sin override (apagado o cuenta anterior) rige el plan del perfil', async () => {
    const svc = load(null);
    expect((await svc.getEffectiveLimits(1)).maxAssistants).toBe(0);
  });
  test('plan pagado Básico', async () => {
    const svc = load('basico');
    expect((await svc.getEffectiveLimits(1)).hasReports).toBe(false);
  });
});

describe('cambio de plan con días pagados y cuentas anteriores', () => {
  const paid = (extra) => ({ trialEndsAt: D('2026-01-16T12:00:00Z'), planId: 'pro', currentPeriodStart: D('2026-01-16T12:00:00Z'), currentPeriodEnd: D('2026-02-16T12:00:00Z'), ...extra });
  const now = D('2026-02-01T12:00:00Z');

  test('al bajar a Básico conserva Pro hasta que empiece el período nuevo', () => {
    expect(s.previousPlanFor(paid(), 'basico', now)).toBe('pro');
    const row = paid({ planId: 'basico', previousPlanId: 'pro', currentPeriodStart: D('2026-02-16T12:00:00Z'), currentPeriodEnd: D('2026-03-16T12:00:00Z') });
    expect(s.computeSubscriptionState(row, { now }).planId).toBe('pro');
    expect(s.computeSubscriptionState(row, { now: D('2026-02-20T12:00:00Z') }).planId).toBe('basico');
  });

  test('al subir, renovar igual o pagar ya vencido no se guarda plan anterior', () => {
    expect(s.previousPlanFor(paid({ planId: 'basico' }), 'pro', now)).toBeNull();
    expect(s.previousPlanFor(paid(), 'pro', now)).toBeNull();
    expect(s.previousPlanFor(paid(), 'basico', D('2026-03-01T12:00:00Z'))).toBeNull();
  });
});

describe('listado público: quién no recibe citas', () => {
  test('solo los vencidos sin pago en revisión con gracia', () => {
    const now = D('2026-03-01T12:00:00Z');
    const rows = [
      { userId: 1, ...trialSub('2026-01-01T12:00:00Z') },
      { userId: 2, ...trialSub('2026-02-25T12:00:00Z') }
    ];
    expect([...s.blockedUserIds(rows, [], now)]).toEqual([1]);
    expect(s.blockedUserIds([], [], now).size).toBe(0);
  });
});
