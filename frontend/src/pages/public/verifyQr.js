/**
 * Saca el código de documento del texto de un QR de CitaMed.
 * Los PDF imprimen enlaces como https://app.citamedve.app/verificar/4CD45F40FEBD1B50
 * (o la ruta vieja /verificar-recipe/CODIGO). Si el QR trae solo el código, también sirve.
 * Devuelve null si el texto no parece un código de CitaMed.
 */
export function codeFromQrText(text) {
  const value = String(text || '').trim();
  if (!value) return null;
  const fromUrl = value.match(/\/verificar(?:-recipe)?\/([A-Za-z0-9-]+)/);
  if (fromUrl) return fromUrl[1].toUpperCase();
  const bare = value.replace(/\s+/g, '');
  return /^[A-Za-z0-9-]{6,40}$/.test(bare) ? bare.toUpperCase() : null;
}

/** Página que abre un QR escaneado. Conserva la llave (#k=...), que es la que muestra el PDF completo */
export function pathFromQrText(text) {
  const code = codeFromQrText(text);
  if (!code) return null;
  const key = String(text).match(/#k=([\w.-]{1,40})$/);
  return `/verificar/${encodeURIComponent(code)}${key ? `#k=${key[1]}` : ''}`;
}
