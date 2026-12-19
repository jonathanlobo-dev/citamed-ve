import { describe, test, expect } from 'vitest';
import { subscriptionNotice, EXPIRED_NOTICE, amountFor, hasPaymentInfo, dayWord, formatDateEs, EXPIRED_PLAN_NOTICE, payableAmount, parseAmount } from './subscriptionUi';

describe('aviso de suscripción', () => {
  test('apagado, cuenta anterior o sin datos: nada', () => {
    expect(subscriptionNotice(null)).toBeNull();
    expect(subscriptionNotice({ enabled: false })).toBeNull();
    expect(subscriptionNotice({ enabled: true, state: 'legacy' })).toBeNull();
  });
  test('prueba: teal y ámbar con 3 o menos', () => {
    expect(subscriptionNotice({ state: 'trial', daysLeft: 10 })).toMatchObject({ tone: 'teal', title: 'Te quedan 10 días de prueba gratis' });
    expect(subscriptionNotice({ state: 'trial', daysLeft: 3 }).tone).toBe('amber');
    expect(subscriptionNotice({ state: 'trial', daysLeft: 1 }).title).toBe('Te quedan 1 día de prueba gratis');
  });
  test('plan activo: solo avisa cuando faltan 5 días o menos', () => {
    expect(subscriptionNotice({ state: 'active', daysLeft: 20 })).toBeNull();
    expect(subscriptionNotice({ state: 'active', daysLeft: 2 }).tone).toBe('amber');
  });
  test('vencido: el texto acordado, sin hablar de deudas', () => {
    const n = subscriptionNotice({ state: 'expired', daysLeft: 0 });
    expect(n.title).toBe(EXPIRED_NOTICE);
    expect(n.title).toBe('Tu prueba terminó. Conservas tus pacientes e historias; elige un plan para volver a recibir citas.');
    expect(n.tone).toBe('red');
  });
  test('en revisión', () => {
    expect(subscriptionNotice({ state: 'in_review', daysLeft: 3 }).title).toMatch(/revisando/);
  });
});

describe('utilidades', () => {
  test('monto para mostrar', () => {
    const plan = { priceMonthlyUsd: 20, annualTotalUsd: 200 };
    expect(amountFor(plan, 'monthly')).toBe(20);
    expect(amountFor(plan, 'annual')).toBe(200);
    expect(amountFor(null, 'monthly')).toBeNull();
  });
  test('datos de pago vacíos', () => {
    expect(hasPaymentInfo({ pagoMovil: '', transferencia: ' ', zelle: '' })).toBe(false);
    expect(hasPaymentInfo({ zelle: 'a@b.com' })).toBe(true);
    expect(dayWord(2)).toBe('2 días');
  });
});

describe('fechas y aviso de vencido', () => {
  test('una fecha sin hora no se corre un día', () => {
    expect(formatDateEs('2026-12-19')).toContain('19');
  });
  test('quien ya pagó ve que venció su plan, no su prueba', () => {
    expect(subscriptionNotice({ enabled: true, state: 'expired', currentPeriodEnd: '2026-12-01T00:00:00Z' }).title).toBe(EXPIRED_PLAN_NOTICE);
  });
});

describe('monto a la tasa del día', () => {
  test('en bolívares con la tasa, en dólares con Zelle', () => {
    expect(payableAmount(20, 'pago_movil', 300.456)).toBe(6009.12);
    expect(payableAmount(20, 'transferencia', null)).toBeNull();
    expect(payableAmount(20, 'zelle', 300.456)).toBe(20);
  });
  test('entiende puntos y comas', () => {
    expect(parseAmount('6.009,12')).toBe(6009.12);
    expect(parseAmount('6009,12')).toBe(6009.12);
    expect(parseAmount('6009.12')).toBe(6009.12);
  });
});
