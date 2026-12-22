/**
 * Reglas de hora de la sala en pantalla (DEC-22). El servidor valida lo mismo
 * (backend/src/utils/roomRules.js); aquí solo sirven para mostrar el botón correcto.
 */
export const CALL_BEFORE_MIN = 15;
export const NO_SHOW_AFTER_MIN = 10;
export const NOT_ARRIVED = ['scheduled', 'waiting', 'en_route'];

export function toMinutes(time) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Minutos del día en Caracas. */
export function caracasMinutes(date = new Date()) {
  return toMinutes(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date));
}

export function caracasToday(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(date);
}

/** No ha llegado, le faltan más de 15 min y no aceptó adelantar. */
export function tooEarlyToCall(entry, now = caracasMinutes()) {
  if (!NOT_ARRIVED.includes(entry?.status) || entry.earlyOffer === 'accepted') return false;
  const at = toMinutes(entry.appointmentTime);
  return at !== null && at - now > CALL_BEFORE_MIN;
}

/** ¿Ya se puede marcar "No asistió"? 10 min después de lo último: el llamado o la hora de la cita. */
export function canMarkNoShow(entry, now = caracasMinutes()) {
  const at = toMinutes(entry?.appointmentTime);
  if (at === null) return true;
  const called = entry.status === 'called' && entry.calledAt ? caracasMinutes(new Date(entry.calledAt)) : 0;
  return now >= Math.max(at, called) + NO_SHOW_AFTER_MIN;
}

/**
 * Qué hace el botón grande: llamar al primero que se puede llamar o, si nadie se puede llamar aún,
 * ofrecer adelantar al primero de la lista.
 */
export function nextAction(queue, now = caracasMinutes()) {
  const waiting = (queue || []).filter((p) => [...NOT_ARRIVED, 'checked_in'].includes(p.status));
  const ready = waiting.find((p) => !tooEarlyToCall(p, now));
  if (ready) return { type: 'call', patient: ready };
  return waiting[0] ? { type: 'early', patient: waiting[0] } : { type: 'none', patient: null };
}

// La sala se abre cada día: lo guardado ayer no la abre sola hoy
const KEY = 'citamed_doctor_online';
export const saveRoomOpen = (outsideHours = false) => localStorage.setItem(KEY, `${caracasToday()}${outsideHours ? '|fuera' : ''}`);
export const saveRoomPaused = () => localStorage.setItem(KEY, 'false');
/** null si hoy no la dejó abierta. */
export function savedRoom() {
  const [day, flag] = String(localStorage.getItem(KEY) || '').split('|');
  return day === caracasToday() ? { outsideHours: flag === 'fuera' } : null;
}

/** ¿Ya estaba en el consultorio cuando lo llamaron? Si avisó después del llamado, viene en camino. */
export function arrivedBeforeCall(patient) {
  if (!patient?.checkInTime || !patient?.calledAt) return false;
  return new Date(patient.checkInTime) <= new Date(patient.calledAt);
}
