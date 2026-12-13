/**
 * Dirección que se muestra al paciente. Al registrarse sin dirección el servidor guarda el
 * texto de relleno "Consultorio Principal"; eso no es una dirección real y no debe mostrarse
 * como si lo fuera (DEF-10).
 */

export const ADDRESS_PENDING_TEXT = 'Dirección por confirmar';

const PLACEHOLDERS = ['consultorio principal', 'av. principal, caracas'];

/** Devuelve la dirección real o null si falta o es solo el texto de relleno. */
export function realAddress(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (PLACEHOLDERS.includes(text.toLowerCase())) return null;
  return text;
}

/** Dirección lista para mostrar: la real o "Dirección por confirmar". */
export function displayAddress(...candidates) {
  for (const c of candidates) {
    const addr = realAddress(c);
    if (addr) return addr;
  }
  return ADDRESS_PENDING_TEXT;
}
