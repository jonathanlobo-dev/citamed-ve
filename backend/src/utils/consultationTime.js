/**
 * consultationTime.js - CitaMed
 * Duración con la que se estiman las esperas cuando el médico aún no tiene consultas
 * finalizadas hoy: la duración de cita que él mismo configuró en su horario (DEF-16),
 * y solo si no configuró nada, 20 minutos.
 */

const DEFAULT_CONSULTATION_MINUTES = 20;

/** Día de la semana (0 = domingo) de una fecha YYYY-MM-DD, sin pasar por zonas horarias. */
function dayOfWeekOf(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
}

/**
 * Elige la duración de cita configurada: la del día consultado si atiende ese día,
 * si no la primera de los demás días activos, si no el valor por defecto.
 */
function pickSlotMinutes(availabilities, dayOfWeek, fallback = DEFAULT_CONSULTATION_MINUTES) {
  const valid = (Array.isArray(availabilities) ? availabilities : [])
    .filter((a) => a && a.isActive !== false && Number(a.slotDuration) > 0);
  const sameDay = valid.find((a) => Number(a.dayOfWeek) === dayOfWeek);
  const chosen = sameDay || valid[0];
  return chosen ? Number(chosen.slotDuration) : fallback;
}

module.exports = { DEFAULT_CONSULTATION_MINUTES, dayOfWeekOf, pickSlotMinutes };
