/**
 * subscriptionUi.js - CitaMed
 * Textos y colores de la suscripción del médico. Funciones puras para poder probarlas.
 */
export const EXPIRED_NOTICE = 'Tu prueba terminó. Conservas tus pacientes e historias; elige un plan para volver a recibir citas.';

export const EXPIRED_PLAN_NOTICE = 'Tu plan venció. Conservas tus pacientes e historias; renueva para volver a recibir citas.';
export const expiredNotice = (sub) => (sub?.currentPeriodEnd ? EXPIRED_PLAN_NOTICE : EXPIRED_NOTICE);

export const METHOD_LABELS = { pago_movil: 'Pago móvil', transferencia: 'Transferencia', zelle: 'Zelle' };
export const CYCLE_LABELS = { monthly: 'Mensual', annual: 'Anual' };
export const PAYMENT_STATUS_LABELS = { pending: 'En revisión', approved: 'Aprobado', rejected: 'Rechazado' };

export const dayWord = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;

/** Tarjeta del inicio y estado de Mi plan. null = no mostrar nada (cuenta anterior o apagado). */
export function subscriptionNotice(sub) {
  if (!sub || sub.enabled === false || !sub.state || sub.state === 'legacy') return null;
  const days = Number(sub.daysLeft) || 0;
  if (sub.state === 'trial') {
    return { tone: days <= 3 ? 'amber' : 'teal', title: `Te quedan ${dayWord(days)} de prueba gratis`, text: 'Tienes todo el plan Pro. Elige tu plan cuando quieras, sin perder días.', action: 'Ver mi plan' };
  }
  if (sub.state === 'active') {
    if (days > 5) return null;
    return { tone: days <= 3 ? 'amber' : 'teal', title: `Tu plan vence en ${dayWord(days)}`, text: 'Renueva a tiempo para no dejar de recibir citas.', action: 'Renovar' };
  }
  if (sub.state === 'in_review') {
    return { tone: 'amber', title: 'Estamos revisando tu pago', text: 'Sigues recibiendo citas con normalidad mientras lo confirmamos.', action: 'Ver mi plan' };
  }
  return { tone: 'red', title: expiredNotice(sub), text: '', action: 'Elegir un plan' };
}

export const NOTICE_TONES = {
  teal: 'border-[#00B9A5]/40 bg-[#E6F4F1]',
  amber: 'border-amber-300 bg-amber-50',
  red: 'border-red-200 bg-red-50'
};

export function formatDateEs(value) {
  if (!value) return '';
  // Una fecha sin hora se fija al mediodía de Caracas para que no se corra un día
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00-04:00` : value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-VE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Caracas' });
}

/** Monto que se debe pagar según los precios de la API de planes (solo para mostrar; el servidor lo calcula). */
export function amountFor(plan, cycle) {
  if (!plan) return null;
  const monthly = Number(plan.priceMonthlyUsd);
  if (!Number.isFinite(monthly)) return null;
  if (cycle === 'annual') {
    const total = Number(plan.annualTotalUsd);
    return Number.isFinite(total) && total > 0 ? total : null;
  }
  return monthly;
}

/** Pago móvil y transferencia se pagan en bolívares; Zelle, en dólares. */
export const currencyFor = (method) => (method === 'zelle' ? 'USD' : 'VES');

/** Monto a pagar en la moneda del método, con la tasa BCV del día. null si falta el precio o la tasa. */
export function payableAmount(usd, method, rate) {
  if (usd === null || usd === undefined) return null;
  if (currencyFor(method) === 'USD') return Number(usd);
  return Number(rate) > 0 ? Math.round(Number(usd) * Number(rate) * 100) / 100 : null;
}

/** Entiende "12.345,67", "12345,67" y "12345.67". */
export function parseAmount(text) {
  const t = String(text ?? '').trim();
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
}

export const hasPaymentInfo = (info) => !!info && ['pagoMovil', 'transferencia', 'zelle'].some((k) => String(info[k] || '').trim());

/** Guarda en el dispositivo el PDF de un recibo. */
export function saveReceiptFile(blob, receiptNumber) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `recibo-${receiptNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
