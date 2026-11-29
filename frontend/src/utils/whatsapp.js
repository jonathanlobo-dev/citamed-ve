/**
 * whatsapp.js - CITAMED.VE
 * Enlaces wa.me al número del consultorio. Lógica pura y compartida (página pública, perfil,
 * directorio y agendar). Venezuela: si el número no trae 58, se agrega y se quita el 0 inicial.
 */

export function normalizeVePhone(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('58')) return digits;
  return `58${digits.replace(/^0+/, '')}`;
}

// Devuelve la URL wa.me o '' si no hay un número usable (mínimo 10 dígitos con código de país)
export function buildWhatsAppUrl(raw, message = '') {
  const phone = normalizeVePhone(raw);
  if (phone.length < 10) return '';
  const base = `https://wa.me/${phone}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
