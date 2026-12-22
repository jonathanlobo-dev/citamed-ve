/**
 * doctorPresence.js - CitaMed
 * Estado de la sala del médico para sus pacientes (DEF-23 / DEC-09):
 *  - 'attending': el médico tiene activado "Atendiendo pacientes".
 *  - 'paused':    lo activó hoy y luego lo apagó (o se desconectó). Nadie pierde su lugar.
 *  - 'closed':    todavía no ha abierto su sala hoy.
 * Vive en memoria (una sola instancia en Render). Si el servidor se reinicia, el médico lo
 * vuelve a enviar al reconectarse.
 */
const { todayCaracas } = require('./dateCaracas');

const state = new Map();
// QA-080: al reiniciar el servidor la memoria queda vacía. Mientras los médicos se reconectan,
// "sin dato" no significa "cerrado": se responde null y la pantalla mantiene lo que ya mostraba.
const BOOTED_AT = Date.now();
const WARMUP_MS = 3 * 60 * 1000; // doctorId(string) -> { online: bool, day: 'YYYY-MM-DD', since: Date }

const key = (id) => String(parseInt(id, 10));

function setOnline(doctorId) {
  state.set(key(doctorId), { online: true, day: todayCaracas(), since: new Date() });
}

/** byDoctor: el médico tocó "En pausa". Si no, solo se cayó su conexión o cambió de pantalla. */
function setOffline(doctorId, { byDoctor = false } = {}) {
  const prev = state.get(key(doctorId));
  state.set(key(doctorId), { online: false, byDoctor, day: prev?.day || todayCaracas(), since: new Date() });
}

/** La sala se abre cada día: una pestaña que quedó abierta desde ayer no cuenta como abierta hoy. */
function openedToday(doctorId) {
  return state.get(key(doctorId))?.day === todayCaracas();
}

function isOnline(doctorId) {
  return openedToday(doctorId) && !!state.get(key(doctorId)).online;
}

/**
 * ¿Se puede llamar? (DEC-22: solo con la sala abierta). Una desconexión no la cierra: la asistente
 * sigue llamando mientras el médico está en la consulta o se le apagó el teléfono.
 */
function canCall(doctorId) {
  const s = state.get(key(doctorId));
  if (!s) return Date.now() - BOOTED_AT < WARMUP_MS;
  return openedToday(doctorId) && (s.online || !s.byDoctor);
}

function presenceOf(doctorId) {
  const s = state.get(key(doctorId));
  if (isOnline(doctorId)) return 'attending';
  if (s && s.day === todayCaracas()) return 'paused';
  if (!s && Date.now() - BOOTED_AT < WARMUP_MS) return null;
  return 'closed';
}

function _reset() { state.clear(); }

module.exports = { setOnline, setOffline, isOnline, openedToday, canCall, presenceOf, _reset };
