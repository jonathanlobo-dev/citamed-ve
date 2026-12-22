/**
 * Textos de citas en español para mostrar al usuario (QA ASI-UX-001, PAC-UX-006).
 */
export const APPOINTMENT_STATUS_LABELS = {
  pending: 'Pendiente',
  confirmed: 'Confirmada',
  in_progress: 'En consulta',
  completed: 'Atendida',
  cancelled_patient: 'Cancelada por el paciente',
  cancelled_doctor: 'Cancelada por el médico',
  no_show: 'No asistió',
  rescheduled: 'Reprogramada'
};

export const appointmentStatusLabel = (status) => APPOINTMENT_STATUS_LABELS[status] || status || '';

/** "14:00:00" -> "14:00" */
export const shortTime = (time) => (time ? String(time).slice(0, 5) : '');

/** "2026-11-21" -> "21/11/2026" sin pasar por new Date (en Caracas se correría un día) */
export const ymdToDmy = (value) => {
  const [y, m, d] = String(value || '').split('T')[0].split('-');
  return y && m && d ? `${d}/${m}/${y}` : String(value || '');
};

/** "17:30:00" -> "5:30 pm" (hora de reloj normal como en el diseño REV1, sin pasar por new Date) */
export function formatTime12(time) {
  if (!/^\d{1,2}:\d{2}/.test(String(time || ''))) return '';
  const [h, m] = String(time).split(':').map(Number);
  const suffix = h < 12 ? 'am' : 'pm';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m || 0).padStart(2, '0')} ${suffix}`;
}

/** Parentesco del contacto de emergencia: nunca mostrar el valor interno («other»). */
export const RELATION_LABELS = {
  spouse: 'Esposo/a', parent: 'Padre/Madre', child: 'Hijo/a', sibling: 'Hermano/a', friend: 'Amigo/a', other: 'Otro',
};
export const relationLabel = (value) => RELATION_LABELS[value] || value || '';

/** Suma días a una fecha 'YYYY-MM-DD' sin pasar por la zona horaria del navegador. */
export function addDaysYmd(ymd, days) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** «martes 15 de diciembre» a partir de 'YYYY-MM-DD' (sin corrimiento de un día en Caracas). */
export function longDayYmd(ymd) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  if (!y || !m || !d) return '';
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[wd]} ${d} de ${MONTHS[m - 1]}`;
}

const WEEKDAYS_CAP = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/**
 * Cuándo es la cita, como en el diseño REV1: «hoy», «mañana», «el jueves» (dentro de la semana)
 * o «el 31 de diciembre». Las dos fechas en 'YYYY-MM-DD'.
 */
export function whenPhrase(ymd, todayYmd) {
  if (!ymd) return '';
  if (ymd === todayYmd) return 'hoy';
  if (ymd === addDaysYmd(todayYmd, 1)) return 'mañana';
  for (let i = 2; i < 7; i += 1) {
    if (ymd === addDaysYmd(todayYmd, i)) {
      const [y, m, d] = ymd.split('-').map(Number);
      return `el ${WEEKDAYS_CAP[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`;
    }
  }
  const [, m, d] = ymd.split('-').map(Number);
  return `el ${d} de ${MONTHS[m - 1]}`;
}

/** ¿La fecha y hora de la cita (hora de Caracas, UTC-4) ya pasó? Sin hora cuenta el día completo. */
export function isPastInCaracas(ymd, time, now = new Date()) {
  const day = String(ymd || '').split('T')[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const hm = /^(\d{1,2}):(\d{2})/.exec(String(time || ''));
  const clock = hm ? `${hm[1].padStart(2, '0')}:${hm[2]}` : '23:59';
  return new Date(`${day}T${clock}:00-04:00`).getTime() < now.getTime();
}

/** Solicitud que se canceló sola porque el consultorio no la aceptó a tiempo (no la canceló el médico). */
export const isExpiredRequest = (appointment) =>
  String(appointment?.status || '').startsWith('cancelled')
  && String(appointment?.cancellationReason || '').startsWith('El consultorio no aceptó la solicitud');
