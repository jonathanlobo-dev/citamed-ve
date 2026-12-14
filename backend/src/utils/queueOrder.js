/**
 * queueOrder.js - CitaMed
 * Orden único de la sala (DEC-04, DEF-22, DEF-31). Lo usan la lista del médico, las sillas y
 * "personas delante" del paciente, así siempre coinciden:
 *   1) en consulta, 2) llamado, 3) los que llegaron, 4) los que no han llegado.
 *   Dentro de cada grupo: por hora de la cita; quien volvió a la sala va al final de su grupo;
 *   empate: hora de llegada y luego id.
 * El número de turno y de silla es el lugar en este orden; nunca se repite ni deja huecos.
 */
const RANK = { in_consultation: 0, called: 1, checked_in: 2 };

function rankOf(status) {
  return Object.prototype.hasOwnProperty.call(RANK, status) ? RANK[status] : 3;
}

function ms(value) {
  const t = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}

function timeKey(entry) {
  const t = String(entry?.appointment?.appointmentTime || entry?.appointmentTime || '').slice(0, 8);
  return t || '99:99:99';
}

function rejoinedAt(entry) {
  return ms(entry?.metadata?.rejoinedAt);
}

function compare(a, b) {
  const ra = rejoinedAt(a);
  const rb = rejoinedAt(b);
  const aBack = ra !== Number.MAX_SAFE_INTEGER;
  const bBack = rb !== Number.MAX_SAFE_INTEGER;
  return rankOf(a.status) - rankOf(b.status)
    || (aBack === bBack ? 0 : aBack ? 1 : -1)
    || (aBack && bBack ? ra - rb : 0)
    || timeKey(a).localeCompare(timeKey(b))
    || ms(a.checkInTime) - ms(b.checkInTime)
    || String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
}

/** Cita aún sin confirmar por el médico: no ocupa número, silla ni "personas delante" (decisión 14/12). */
function isPendingAppointment(entry) {
  return entry?.appointment?.status === 'pending';
}

/** Devuelve una copia ordenada, sin citas pendientes; no cambia el arreglo recibido. */
function sortByRoomRule(entries) {
  return (entries || []).filter((e) => !isPendingAppointment(e)).sort(compare);
}

/** Lugar en la sala (sin contar a quien está en consulta). 1 = el siguiente. */
function waitingOrder(entries) {
  return sortByRoomRule(entries).filter((e) => e.status !== 'in_consultation');
}

module.exports = { sortByRoomRule, waitingOrder, rankOf, compare, isPendingAppointment };
