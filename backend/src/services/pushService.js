/**
 * pushService.js - CitaMed
 * Notificaciones push del navegador (Web Push). Llegan aunque la app esté cerrada:
 * en Android siempre, en iPhone solo si CitaMed está instalada en la pantalla de inicio.
 * Se apaga sola si faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY.
 */
const webpush = require('web-push');
const db = require('../models');

const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:soporte@citamedve.app';
const enabled = Boolean(PUBLIC_KEY && PRIVATE_KEY);

if (enabled) {
  try {
    webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);
  } catch (error) {
    console.error('[push] Llaves VAPID no válidas:', error.message);
  }
}

/** Valida la suscripción que manda el navegador. */
function cleanSubscription(sub) {
  const endpoint = sub && typeof sub.endpoint === 'string' ? sub.endpoint : '';
  const p256dh = sub && sub.keys && typeof sub.keys.p256dh === 'string' ? sub.keys.p256dh : '';
  const auth = sub && sub.keys && typeof sub.keys.auth === 'string' ? sub.keys.auth : '';
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return null;
  }
  return { endpoint, p256dh, auth };
}

async function save(userId, subscription, userAgent) {
  const sub = cleanSubscription(subscription);
  if (!sub) {
    const err = new Error('Suscripción no válida');
    err.statusCode = 400;
    throw err;
  }
  await db.sequelize.query(
    `INSERT INTO push_subscriptions ("userId", endpoint, p256dh, auth, "userAgent")
     VALUES (:userId, :endpoint, :p256dh, :auth, :ua)
     ON CONFLICT (endpoint) DO UPDATE SET "userId" = :userId, p256dh = :p256dh, auth = :auth,
       "userAgent" = :ua, "updatedAt" = NOW()`,
    { replacements: { userId, ...sub, ua: String(userAgent || '').slice(0, 300) } }
  );
}

async function remove(userId, endpoint) {
  await db.sequelize.query('DELETE FROM push_subscriptions WHERE "userId" = :userId AND endpoint = :endpoint', {
    replacements: { userId, endpoint: String(endpoint || '') }
  });
}

/** Envía a todos los equipos del usuario. Nunca lanza. Borra suscripciones vencidas. */
async function sendToUser(userId, { title, body, url = '/', tag } = {}) {
  if (!enabled || !userId) return 0;
  try {
    const [rows] = await db.sequelize.query(
      'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE "userId" = :userId',
      { replacements: { userId } }
    );
    const payload = JSON.stringify({ title, body, url, tag });
    let sent = 0;
    await Promise.all(rows.map(async (r) => {
      try {
        await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload, { TTL: 600, urgency: 'high' });
        sent += 1;
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await db.sequelize.query('DELETE FROM push_subscriptions WHERE endpoint = :endpoint', { replacements: { endpoint: r.endpoint } });
        } else {
          console.error('[push] Error al enviar:', error.statusCode || error.message);
        }
      }
    }));
    return sent;
  } catch (error) {
    console.error('[push] Error:', error.message);
    return 0;
  }
}

module.exports = { enabled, publicKey: PUBLIC_KEY, save, remove, sendToUser, cleanSubscription };
