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

function setOffline(doctorId) {
  const prev = state.get(key(doctorId));
  state.set(key(doctorId), { online: false, day: prev?.day || todayCaracas(), since: new Date() });
}

function isOnline(doctorId) {
  return !!state.get(key(doctorId))?.online;
}

function presenceOf(doctorId) {
  const s = state.get(key(doctorId));
  if (s?.online) return 'attending';
  if (s && s.day === todayCaracas()) return 'paused';
  if (!s && Date.now() - BOOTED_AT < WARMUP_MS) return null;
  return 'closed';
}

function _reset() { state.clear(); }

module.exports = { setOnline, setOffline, isOnline, presenceOf, _reset };
