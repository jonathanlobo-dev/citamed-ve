/**
 * shareKey.js - CITAMED.VE
 * Llave del enlace para ver un documento completo sin iniciar sesión. El código del QR solo verifica
 * (iniciales del paciente); para abrir el PDF hace falta además esta llave, firmada y con vencimiento.
 * No se guarda en la base: se calcula con el código, la fecha de vencimiento y un secreto del servidor.
 */

const crypto = require('crypto');

const DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

function sign(code, expiry) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET no configurado');
  return crypto.createHmac('sha256', secret).update(`documento-compartido:${code}:${expiry}`).digest('base64url').slice(0, 22);
}

/** null si falta el código o el secreto: sin llave el enlace solo verifica */
function createShareKey(code, now = Date.now()) {
  if (!code || !process.env.JWT_SECRET) return null;
  const expiry = (Math.floor(now / DAY_MS) + DAYS + 1).toString(36); // días completos desde 1970
  return `${expiry}.${sign(code, expiry)}`;
}

/** 'ok' | 'expired' | 'invalid' */
function checkShareKey(code, key, now = Date.now()) {
  const match = /^([0-9a-z]{1,6})\.([\w-]{22})$/.exec(typeof key === 'string' ? key : '');
  if (!match) return 'invalid';
  if (!crypto.timingSafeEqual(Buffer.from(sign(code, match[1])), Buffer.from(match[2]))) return 'invalid';
  return parseInt(match[1], 36) * DAY_MS > now ? 'ok' : 'expired';
}

module.exports = { createShareKey, checkShareKey, DAYS };
