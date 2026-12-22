/**
 * modelCooldown - CitaMed
 * Si un modelo de IA se cuelga o está saturado, pasa al final de la fila por 10 minutos. Así el
 * médico no espera 12 segundos en cada dictado antes de que responda el siguiente modelo.
 * No se descarta: si los demás fallan, se intenta igual. Vive en memoria y se borra al reiniciar.
 */
const COOLDOWN_MS = 10 * 60 * 1000;
const COOLDOWN_CODES = ['AI_TIMEOUT', 'HTTP_429', 'HTTP_503', 'HTTP_404'];

function createModelCooldown() {
  const until = new Map();
  const key = (item) => `${item.provider}:${item.model}`;
  const resting = (item, now) => (until.get(key(item)) || 0) > now;

  return {
    failed(item, errorCode, now = Date.now()) {
      if (COOLDOWN_CODES.includes(errorCode)) until.set(key(item), now + COOLDOWN_MS);
    },
    succeeded(item) {
      until.delete(key(item));
    },
    /** Mismo orden de prioridad, con los que están en pausa al final */
    order(chain, now = Date.now()) {
      return [...chain.filter((i) => !resting(i, now)), ...chain.filter((i) => resting(i, now))];
    }
  };
}

module.exports = { createModelCooldown, COOLDOWN_MS };
