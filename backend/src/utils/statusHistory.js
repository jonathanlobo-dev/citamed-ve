/**
 * statusHistory.js - CitaMed
 * Historial de estados de una cita: cada cambio queda con fecha, estado, estado anterior,
 * motivo y quién lo hizo (DEF-12).
 *
 * Se devuelve SIEMPRE un arreglo nuevo: Sequelize no detecta cambios al hacer push sobre el
 * arreglo guardado en la columna JSONB, y por eso antes solo quedaba el estado inicial.
 */

/** Quién hizo el cambio. Acepta un usuario (req.user) o un rol suelto. */
function actorOf(user, fallbackRole = null) {
  if (user && typeof user === 'object') {
    return { role: user.role || fallbackRole || null, userId: user.id ?? null };
  }
  if (typeof user === 'string' && user) return { role: user, userId: null };
  return { role: fallbackRole || null, userId: null };
}

/** Arreglo nuevo con el cambio de estado agregado al final. */
function appendStatusEntry(history, { status, previousStatus = null, reason = null, by = null, at = new Date() }) {
  const base = Array.isArray(history) ? history : [];
  return [
    ...base,
    {
      status,
      timestamp: at instanceof Date ? at.toISOString() : at,
      reason: reason || null,
      previousStatus,
      by: by || null
    }
  ];
}

module.exports = { actorOf, appendStatusEntry };
