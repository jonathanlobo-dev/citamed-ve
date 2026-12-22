/**
 * Recupera la app cuando no carga una de sus partes. Durante una publicación, el sitio puede responder
 * la página de inicio en lugar de un archivo de /assets/ y el navegador la guarda un año: sin esto, la
 * pantalla queda en blanco aunque se recargue. Se vuelven a bajar los archivos y se recarga una vez.
 */
const KEY = 'citamed_chunk_retry';
const WAIT_MS = 60000; // si vuelve a fallar enseguida no se recarga en bucle

export function assetUrls(entries, message = '') {
  const fromError = /https?:\/\/\S+\/assets\/\S+?\.(?:js|css)/.exec(message);
  const urls = entries.map((e) => e.name).filter((u) => /\/assets\/.+\.(js|css)$/.test(u));
  return [...new Set([...(fromError ? [fromError[0]] : []), ...urls])];
}

export function shouldRetry(last, now = Date.now()) {
  return !last || now - Number(last) > WAIT_MS;
}

export function installChunkRecovery() {
  window.addEventListener('vite:preloadError', (event) => {
    if (!shouldRetry(sessionStorage.getItem(KEY))) return;
    event.preventDefault();
    sessionStorage.setItem(KEY, String(Date.now()));
    const urls = assetUrls(performance.getEntriesByType('resource'), String(event.payload?.message || ''));
    const clearShell = 'caches' in window
      ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {})
      : Promise.resolve();
    clearShell
      .then(() => Promise.allSettled(urls.map((u) => fetch(u, { cache: 'reload' }))))
      .then(() => window.location.reload());
  });
}
