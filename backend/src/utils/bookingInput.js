/**
 * bookingInput.js - CitaMed
 * Revisa los datos de una reserva ANTES de tocar la base de datos, para que el usuario reciba
 * un mensaje claro en español y no el texto técnico del motor (DEF-13).
 */

const ID_FIELDS = [
  ['doctorProfileId', 'El médico indicado no es válido.'],
  ['doctorId', 'El médico indicado no es válido.'],
  ['specialtyId', 'La especialidad indicada no es válida.'],
  ['clinicId', 'El consultorio indicado no es válido.'],
  ['locationId', 'La sede indicada no es válida.']
];

/** true si la cadena YYYY-MM-DD es una fecha que existe (2026-02-30 no existe). */
function isRealDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
}

function isValidTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(String(value || ''));
}

/**
 * Devuelve { code, message } con el primer problema, o null si todo está bien.
 * `today` es la fecha de hoy en Caracas (YYYY-MM-DD).
 */
function validateBookingInput(body = {}, today) {
  for (const [field, message] of ID_FIELDS) {
    const v = body[field];
    if (v === undefined || v === null || v === '') continue;
    if (!/^\d+$/.test(String(v)) || Number(v) < 1) return { code: 'INVALID_ID', message };
  }

  if (!body.appointmentDate) {
    return { code: 'DATE_REQUIRED', message: 'Elige la fecha de la cita.' };
  }
  if (!isRealDate(body.appointmentDate)) {
    return { code: 'INVALID_DATE', message: 'La fecha no es válida. Usa el formato AAAA-MM-DD, por ejemplo 2026-12-20.' };
  }
  if (today && body.appointmentDate < today) {
    return { code: 'PAST_DATE', message: 'Esa fecha ya pasó. Elige una fecha de hoy en adelante.' };
  }

  if (!body.appointmentTime) {
    return { code: 'TIME_REQUIRED', message: 'Elige la hora de la cita.' };
  }
  if (!isValidTime(body.appointmentTime)) {
    return { code: 'INVALID_TIME', message: 'La hora no es válida. Usa el formato HH:MM, por ejemplo 09:30.' };
  }

  return null;
}

/** Los errores del motor de base de datos nunca se muestran tal cual al usuario. */
function isDatabaseError(error) {
  return Boolean(error && typeof error.name === 'string' && error.name.startsWith('Sequelize'));
}

const GENERIC_BOOKING_ERROR = 'No pudimos registrar la cita. Revisa los datos e intenta de nuevo.';

module.exports = { validateBookingInput, isRealDate, isValidTime, isDatabaseError, GENERIC_BOOKING_ERROR };
