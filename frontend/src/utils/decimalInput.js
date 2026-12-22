/**
 * Campos de números con decimales (signos vitales). Los navegadores en español
 * ignoran la coma en un campo numérico: "36,5" quedaba como 365. Por eso los campos
 * son de texto y aquí se acepta coma o punto, siempre guardando punto.
 */
export function toDecimalInput(raw) {
  const s = String(raw ?? '').replace(/,/g, '.').replace(/[^\d.]/g, '');
  const dot = s.indexOf('.');
  return dot === -1 ? s : s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
}

/** Como toDecimalInput, pero conserva el signo menos: se marca como inválido en vez de volverse positivo. */
export function toVitalInput(raw) {
  const s = String(raw ?? '').trim();
  return (s.startsWith('-') ? '-' : '') + toDecimalInput(s);
}

// Los mismos límites que valida el servidor (backend/src/utils/clinicalNote.js)
export const VITAL_LIMITS = {
  systolic: [50, 260],
  diastolic: [30, 160],
  heartRate: [20, 250],
  respiratoryRate: [5, 80],
  temperature: [30, 45],
  oxygenSaturation: [50, 100],
  weightKg: [0.5, 400],
  heightCm: [30, 250],
  glucose: [20, 800]
};

/**
 * Para el guardado automático: cada signo inválido se cambia por el último guardado (o se omite si
 * no había), así no se borra del servidor y el resto de la nota sí se guarda.
 * Devuelve { vitalSigns, errors }.
 */
export function splitVitals(vitalSigns = {}, saved = {}) {
  const clean = { ...vitalSigns };
  const errors = {};
  for (const [key, [min, max]] of Object.entries(VITAL_LIMITS)) {
    const value = clean[key];
    if (value === '' || value === null || value === undefined) continue;
    const num = Number(value);
    if (num >= min && num <= max) continue;
    errors[key] = `Fuera de rango (${min} a ${max}): no se guardó`;
    const previous = saved?.[key];
    if (previous !== undefined && previous !== null && previous !== '') clean[key] = previous;
    else delete clean[key];
  }
  return { vitalSigns: clean, errors };
}
