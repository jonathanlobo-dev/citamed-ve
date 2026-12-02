/**
 * Enlace "Cómo llegar": abre Google Maps (o la app de mapas del celular) buscando
 * el consultorio por su nombre y dirección escrita. No hace falta GPS ni mapa propio.
 */
export function buildMapsUrl({ clinicName, address, city, state } = {}) {
  const parts = [clinicName, address, city, state, 'Venezuela']
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean);
  if (!address || !String(address).trim()) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`;
}
