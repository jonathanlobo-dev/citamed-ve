/**
 * notificationService.js - CitaMed
 * Un aviso = una fila en la bandeja (campanita) + evento en vivo por Socket.io + push al teléfono.
 * Nunca lanza: un aviso que falla no debe frenar la cita, el turno ni el récipe.
 */
const db = require('../models');
const pushService = require('./pushService');
const { whenText } = require('../utils/notificationText');

const NEW_EVENT = 'notif:new';

function emitLive(userId, notification) {
  try {
    const { getIO } = require('../config/socket');
    getIO().of('/notifications').to(`user:${userId}`).emit(NEW_EVENT, notification);
  } catch { /* sin socket (pruebas o arranque): queda en la bandeja y el push */ }
}

/**
 * @param {number} userId destinatario
 * @param {{type?: string, title: string, body?: string, url?: string, push?: boolean, tag?: string}} n
 */
async function notify(userId, { type = 'general', title, body = '', url = null, push = true, tag } = {}) {
  if (!userId || !title) return null;
  let row = null;
  try {
    const [rows] = await db.sequelize.query(
      `INSERT INTO notifications ("userId", type, title, body, url)
       VALUES (:userId, :type, :title, :body, :url)
       RETURNING id, type, title, body, url, read, "createdAt"`,
      { replacements: { userId, type: String(type).slice(0, 40), title: String(title).slice(0, 150), body: String(body || '').slice(0, 500), url: url ? String(url).slice(0, 300) : null } }
    );
    row = rows[0] || null;
    if (row) emitLive(userId, row);
  } catch (error) {
    console.error('[notify] No se guardó el aviso:', error.message);
  }
  if (push) {
    pushService.sendToUser(userId, { title, body, url: url || '/', tag: tag || type }).catch(() => {});
  }
  return row;
}

async function list(userId, limit = 40) {
  const [items] = await db.sequelize.query(
    `SELECT id, type, title, body, url, read, "createdAt" FROM notifications
     WHERE "userId" = :userId ORDER BY "createdAt" DESC LIMIT :limit`,
    { replacements: { userId, limit } }
  );
  const [[{ count }]] = await db.sequelize.query(
    'SELECT COUNT(*)::int AS count FROM notifications WHERE "userId" = :userId AND read = false',
    { replacements: { userId } }
  );
  return { items, unread: count };
}

async function markRead(userId, id) {
  await db.sequelize.query('UPDATE notifications SET read = true WHERE id = :id AND "userId" = :userId', { replacements: { id, userId } });
}

async function markAllRead(userId) {
  await db.sequelize.query('UPDATE notifications SET read = true WHERE "userId" = :userId AND read = false', { replacements: { userId } });
}

async function remove(userId, id) {
  await db.sequelize.query('DELETE FROM notifications WHERE id = :id AND "userId" = :userId', { replacements: { id, userId } });
}

async function nameOf(userId) {
  try {
    const user = await db.User.findByPk(userId, { attributes: ['firstName', 'lastName'] });
    return user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Un paciente' : 'Un paciente';
  } catch { return 'Un paciente'; }
}

/** Lanza notify sin esperar ni romper el flujo que lo llama. */
function notifyLater(userId, n) {
  setImmediate(() => { notify(userId, n).catch(() => {}); });
}

module.exports = { notify, notifyLater, whenText, nameOf, list, markRead, markAllRead, remove, NEW_EVENT };
