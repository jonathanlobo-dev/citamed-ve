/**
 * roomRules.js - CitaMed
 * Reglas de hora de la sala (DEC-22, aprobadas por el cliente el 22/12). Funciones puras: reciben
 * los minutos del día en Caracas, así se prueban sin reloj ni base de datos.
 *  - Abrir la sala: dentro del horario del médico, desde 30 min antes. Fuera, con confirmación.
 *  - Llamar: siempre a quien ya llegó; a quien no ha llegado, si faltan 15 min o menos para su
 *    cita o si aceptó adelantarla.
 *  - Iniciar consulta: con el paciente en el consultorio (o si es a distancia o a domicilio).
 *  - No asistió: 10 min después de lo último entre el llamado y la hora de la cita.
 */
const OPEN_BEFORE_MIN = 30;
const CALL_BEFORE_MIN = 15;
const NO_SHOW_AFTER_MIN = 10;

const NOT_ARRIVED = ['scheduled', 'waiting', 'en_route'];
const REMOTE_TYPES = ['telemedicine', 'home_visit'];

/** "14:05:00" -> 845; null si no hay hora. */
function toMinutes(time) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 845 -> "2:05 pm" */
function label(minutes) {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  return `${((h + 11) % 12) + 1}:${String(total % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** ¿Puede abrir la sala ahora? rows = horario semanal del médico. */
function openRule(rows, dayOfWeek, now) {
  const blocks = (Array.isArray(rows) ? rows : [])
    .filter((r) => r && r.isActive !== false && Number(r.dayOfWeek) === dayOfWeek)
    .map((r) => ({ start: toMinutes(r.startTime), end: toMinutes(r.endTime) }))
    .filter((b) => b.start !== null && b.end !== null)
    .sort((a, b) => a.start - b.start);

  if (blocks.some((b) => now >= b.start - OPEN_BEFORE_MIN && now <= b.end)) {
    const current = blocks.find((b) => now >= b.start - OPEN_BEFORE_MIN && now <= b.end);
    return { ok: true, opensAt: now < current.start ? label(current.start) : null, message: null };
  }
  const next = blocks.find((b) => now < b.start - OPEN_BEFORE_MIN);
  if (next) {
    return {
      ok: false,
      opensAt: label(next.start),
      message: `Tu sala abre a las ${label(next.start)}. Puedes abrirla desde las ${label(next.start - OPEN_BEFORE_MIN)}.`
    };
  }
  return {
    ok: false,
    opensAt: null,
    message: blocks.length ? 'Tu horario de hoy ya terminó.' : 'Hoy no tienes horario de atención.'
  };
}

const isRemote = (appointment) => REMOTE_TYPES.includes(appointment?.appointmentType);
const earlyStatus = (entry) => entry?.metadata?.earlyOffer?.status || null;

/** null si se puede llamar; si no, el motivo. */
function callBlock(entry, appointment, now) {
  if (!NOT_ARRIVED.includes(entry?.status)) return null;
  if (earlyStatus(entry) === 'accepted') return null;
  const at = toMinutes(appointment?.appointmentTime);
  if (at === null || at - now <= CALL_BEFORE_MIN) return null;
  return {
    code: 'TOO_EARLY_TO_CALL',
    message: `Su cita es a las ${label(at)} y todavía no ha llegado. Puedes ofrecerle adelantarla.`
  };
}

/** ¿El paciente está para iniciar la consulta? */
function hasArrived(entry, appointment) {
  if (isRemote(appointment)) return true;
  return ['checked_in', 'in_consultation'].includes(entry?.status)
    || Boolean(entry?.status === 'called' && entry?.checkInTime);
}

/** Minuto del día desde el que se puede marcar "No asistió". calledAt en minutos del día o null. */
function noShowFrom(appointmentTime, calledAt = null) {
  const at = toMinutes(appointmentTime);
  if (at === null) return null;
  return Math.max(at, calledAt === null ? 0 : calledAt) + NO_SHOW_AFTER_MIN;
}

function ruleError(code, message, extra = {}) {
  const err = new Error(message);
  err.statusCode = 409;
  err.code = code;
  return Object.assign(err, extra);
}

module.exports = {
  OPEN_BEFORE_MIN, CALL_BEFORE_MIN, NO_SHOW_AFTER_MIN, NOT_ARRIVED,
  toMinutes, label, openRule, isRemote, earlyStatus, callBlock, hasArrived, noShowFrom, ruleError
};
