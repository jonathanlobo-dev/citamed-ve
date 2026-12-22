/**
 * vesEquivalent - CitaMed
 * Bolívares que equivalen a un pago. Los pagos en dólares (efectivo, Zelle) no guardan monto en
 * bolívares: se calcula con la tasa BCV que quedó registrada en ese mismo pago.
 */
function vesEquivalent(payment) {
  const ves = Number(payment?.amountVes || 0);
  if (ves > 0) return ves;
  const usd = Number(payment?.amountUsd || 0);
  const rate = Number(payment?.exchangeRate || 0);
  return Math.round(usd * rate * 100) / 100;
}

module.exports = { vesEquivalent };
