/** "9/12 a las 8:00 a. m." sin pasar la fecha por new Date (en Caracas se corre un día). */
function whenText(date, time) {
  const [, m, d] = String(date || '').split('-');
  const [hh = '0', mm = '00'] = String(time || '').split(':');
  const h = Number(hh);
  const hour = `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  return d ? `${Number(d)}/${Number(m)} a las ${hour}` : hour;
}

const PAY_METHODS = {
  pago_movil: 'pago móvil', transferencia: 'transferencia', zelle: 'Zelle',
  efectivo_usd: 'efectivo en dólares', efectivo_ves: 'efectivo en bolívares'
};

/** "Rosa Prueba reportó $45,00 por pago móvil (Bs. 42.680,87). Confírmalo en Cobros." */
function reportedPaymentText(patientName, { amountUsd, amountVes, method }) {
  const money = (n) => Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ves = Number(amountVes) > 0 ? ` (Bs. ${money(amountVes)})` : '';
  return `${patientName} reportó $${money(amountUsd)} por ${PAY_METHODS[method] || 'otro método'}${ves}. Confírmalo en Cobros.`;
}

/** El consultorio movió la cita: de cuándo a cuándo, y el motivo si lo escribieron. */
function movedByClinicText(before, after, reason) {
  const why = String(reason || '').trim();
  return `El consultorio pasó tu cita del ${whenText(before.appointmentDate, before.appointmentTime)} al ${whenText(after.appointmentDate, after.appointmentTime)}`
    + `${why ? ` Motivo: ${why.slice(0, 120).replace(/[.\s]+$/, '')}.` : ''} Si no puedes, cámbiala en Mis citas.`;
}

module.exports = { whenText, reportedPaymentText, movedByClinicText };
