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
  const { enabled, publicKey } = await getPushConfig();
  if (!enabled || !publicKey) throw new Error('Los avisos no están disponibles todavía.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('No diste permiso para los avisos. Puedes activarlo en los ajustes del navegador.');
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
