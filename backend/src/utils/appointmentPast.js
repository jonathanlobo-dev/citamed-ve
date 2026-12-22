/**
 * appointmentPast.js - CitaMed
 * ¿La fecha y hora de la cita ya pasaron en Caracas? Se comparan textos 'YYYY-MM-DD HH:mm', así no
 * depende de la zona del servidor (Render está en UTC).
 */
const { todayCaracas, nowTimeCaracas } = require('./dateCaracas');

function hasPassed(appointmentDate, appointmentTime, now = new Date()) {
  const date = String(appointmentDate || '').slice(0, 10);
  const time = String(appointmentTime || '').slice(0, 5);
  if (!date || !time) return false;
  return `${date} ${time}` < `${todayCaracas(now)} ${nowTimeCaracas(now)}`;
}

module.exports = { hasPassed };
