/** Número de la cita en una dirección de la sala: /sala-espera/784 o /paciente/sala-espera/784 */
const roomId = (path) => String(path || '').match(/\/sala-espera\/(\d+)/)?.[1] || null;

/** ¿El paciente ya está viendo la sala de la cita de este aviso? */
export function isWatchingRoom(noticeUrl, currentPath) {
  const id = roomId(noticeUrl);
  return Boolean(id) && id === roomId(currentPath);
}
