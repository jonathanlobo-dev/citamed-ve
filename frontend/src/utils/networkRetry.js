/**
 * Conexión lenta (datos móviles): una lectura que se corta sin respuesta del servidor se reintenta
 * una sola vez. Las peticiones que guardan (POST, PUT, PATCH, DELETE) nunca se repiten solas,
 * para no duplicar citas, cobros ni documentos.
 */
export const NETWORK_ERROR_MESSAGE =
  'La conexión está lenta o se cortó. Revisa tu señal e intenta de nuevo.';

export function isNetworkFailure(error) {
  return Boolean(error) && !error.response && error.code !== 'ERR_CANCELED';
}

export function shouldRetryRequest(error) {
  const config = error?.config;
  if (!config || config.__citamedRetried) return false;
  if (String(config.method || 'get').toLowerCase() !== 'get') return false;
  return isNetworkFailure(error);
}
