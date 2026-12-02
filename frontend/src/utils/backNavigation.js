/**
 * Botón "Volver" de la barra superior (mismo criterio que NeosVet): si hay una pantalla
 * anterior dentro de CitaMed se regresa a ella; si se entró directo (enlace, app instalada),
 * se va al inicio de su rol. En las pantallas de inicio no se muestra.
 */
const HOME_PATHS = ['/', '/login', '/registro', '/medico/dashboard', '/dashboard', '/asistente', '/admin'];

export function homePathFor(role) {
  if (role === 'doctor') return '/medico/dashboard';
  if (role === 'assistant') return '/asistente';
  if (role === 'admin') return '/admin';
  return '/dashboard';
}

export function showBackButton(pathname, user) {
  if (!user) return false;
  const path = String(pathname || '/').replace(/\/+$/, '') || '/';
  return !HOME_PATHS.includes(path);
}

/** El historial del navegador lo maneja React Router: idx > 0 = hay pantalla anterior propia. */
export function hasPreviousScreen(historyState) {
  return Boolean(historyState && typeof historyState.idx === 'number' && historyState.idx > 0);
}
