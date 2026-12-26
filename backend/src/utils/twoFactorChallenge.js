/**
 * twoFactorChallenge.js - CitaMed
 * Pase corto que se entrega cuando la contraseña ya fue correcta y falta el código de la app.
 * Sin este pase no se acepta ningún código: el segundo paso nunca reemplaza a la contraseña.
 * No sirve como sesión: no lleva "id" ni "pwv", que es lo que exige el middleware de autenticación.
 */
const jwt = require('jsonwebtoken');
const { passwordFingerprint } = require('./tokenFingerprint');

const PURPOSE = '2fa-login';

function createChallenge(user) {
  return jwt.sign(
    { purpose: PURPOSE, uid: user.id, pf: passwordFingerprint(user) },
    process.env.JWT_SECRET,
    { expiresIn: '10m', algorithm: 'HS256' }
  );
}

/** Devuelve { uid, pf } o null si el pase es falso, venció o es otro tipo de token. */
function readChallenge(token) {
  try {
    const data = jwt.verify(String(token || ''), process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return data.purpose === PURPOSE && data.uid && data.pf ? { uid: data.uid, pf: data.pf } : null;
  } catch {
    return null;
  }
}

/** La contraseña no cambió desde que se entregó el pase. */
function challengeMatches(challenge, user) {
  return !!challenge && !!user && challenge.uid === user.id && challenge.pf === passwordFingerprint(user);
}

module.exports = { createChallenge, readChallenge, challengeMatches };
