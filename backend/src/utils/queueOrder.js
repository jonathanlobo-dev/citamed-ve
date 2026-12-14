/**
 * queueOrder.js - CitaMed
 * Orden de la sala con la regla del 13/12 (DEF-22): en consulta, llamado, los que llegaron
 * (por hora de cita) y luego los que no han llegado (por hora de cita). El número de turno y
 * de silla se calcula al vuelo con este orden, así nunca hay dos iguales ni huecos.
 */
const RANK = { in_consultation: 0, called: 1, checked_in: 2 };

function rankOf(status) {
  return Object.prototype.hasOwnProperty.call(RANK, status) ? RANK[status] : 3;
}

function timeOf(entry) {
  const t = entry?.checkInTime ? new Date(entry.checkInTime).getTime() : NaN;
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}

/** Devuelve una copia ordenada; no cambia el arreglo recibido. */
function sortByRoomRule(entries) {
  return [...(entries || [])].sort((a, b) =>
    rankOf(a.status) - rankOf(b.status)
    || (Number(a.position) || 0) - (Number(b.position) || 0)
    || timeOf(a) - timeOf(b)
    || (Number(a.id) || 0) - (Number(b.id) || 0));
}

module.exports = { sortByRoomRule, rankOf };
