// Avisos push del navegador (QA Nacho 08/12). En iPhone solo con CitaMed instalada en inicio.
import api from './api';

const toKey = (base64) => {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined';

export const isIosWithoutInstall = () => {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const installed = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  return ios && !installed;
};

/** Los avisos viejos de cita apuntan a la agenda sin día: la fecha se toma del texto («el 14/12 a las…»). */
export function agendaUrlOf(n) {
  const m = n?.url === '/medico/agenda' && /(\d{1,2})\/(\d{1,2}) a las/.exec(n.body || '');
  if (!m) return n?.url;
  const created = new Date(n.createdAt || Date.now());
  // Un aviso de diciembre puede hablar de una cita de enero
  const year = created.getFullYear() + (Number(m[2]) < created.getMonth() - 5 ? 1 : 0);
  return `/medico/agenda?fecha=${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}&canceladas=1`;
}

/** La persona (o el teléfono) ya dijo que no: el navegador no vuelve a preguntar, hay que ir a Ajustes. */
export const pushBlocked = () => typeof Notification !== 'undefined' && Notification.permission === 'denied';

/** Pasos para volver a permitir los avisos, según el equipo. */
export function unblockSteps(ua = navigator.userAgent) {
  if (/iphone|ipad|ipod/i.test(ua)) {
    return ['Abre Ajustes de tu iPhone y entra en Notificaciones.', 'Busca CitaMed en la lista y tócala.', 'Activa «Permitir notificaciones» y vuelve aquí.'];
  }
  if (/android/i.test(ua)) {
    return ['Mantén presionado el ícono de CitaMed y toca Información de la app.', 'Entra en Notificaciones y actívalas.', 'Vuelve aquí.'];
  }
  return ['Toca el ícono a la izquierda de la dirección de la página.', 'En Notificaciones, elige Permitir.', 'Recarga la página.'];
}

export async function getPushConfig() {
  const res = await api.get('/push/public-key');
  return res.data?.data || { enabled: false };
}

async function getRegistration() {
  return (await navigator.serviceWorker.getRegistration()) || null;
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush() {
  // El permiso va PRIMERO: el iPhone solo muestra la pregunta si se pide justo al tocar el botón.
  // Antes se consultaba al servidor y para cuando respondía el toque ya no contaba.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    const err = new Error('No se activó el permiso. Toca «Activar avisos» otra vez y elige Permitir.');
    err.blocked = Notification.permission === 'denied';
    throw err;
  }
  const { enabled, publicKey } = await getPushConfig();
  if (!enabled || !publicKey) throw new Error('Los avisos no están disponibles todavía.');
  const reg = await getRegistration();
  if (!reg) throw new Error('Recarga la página e intenta de nuevo.');
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) }));
  await api.post('/push/subscribe', { subscription: sub.toJSON() });
  return sub;
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  await api.post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}

export const sendTestPush = () => api.post('/push/test');

/**
 * Al abrir CitaMed: si el permiso sigue dado, revisa la suscripción y se la vuelve a mandar al
 * servidor (la recrea si el navegador la perdió). No pide permisos ni muestra nada. Nunca lanza.
 */
const SYNC_KEY = 'citamed_push_sync';
const SYNC_GAP_MS = 6 * 60 * 60 * 1000; // una vez cada 6 horas por equipo: no gasta Render ni Supabase de más

export async function syncPush() {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return false;
    const lastSync = Number(localStorage.getItem(SYNC_KEY) || 0);
    if (Date.now() - lastSync < SYNC_GAP_MS) return false;
    const { enabled, publicKey } = await getPushConfig();
    if (!enabled || !publicKey) return false;
    const reg = await getRegistration();
    if (!reg) return false;
    const sub = (await reg.pushManager.getSubscription())
      || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) }));
    await api.post('/push/subscribe', { subscription: sub.toJSON() });
    localStorage.setItem(SYNC_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}
