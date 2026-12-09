/** Saca el archivo principal (index-HASH.js) de un HTML. Cambia en cada versión publicada. */
export function mainBundleFrom(html) {
  const m = /\/assets\/index-[\w-]+\.js/.exec(String(html || ''));
  return m ? m[0] : null;
}

/** El archivo principal con el que se abrió esta pestaña. */
export function currentBundle(doc = document) {
  const el = [...doc.querySelectorAll('script[src]')].find((s) => /\/assets\/index-[\w-]+\.js/.test(s.getAttribute('src')));
  return el ? mainBundleFrom(el.getAttribute('src')) : null;
}
