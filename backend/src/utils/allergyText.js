// Convierte lo que escribe el paciente en el campo de alergias en una lista de alérgenos.
// Respuestas como "Ninguna", "NADA" o "No" (vistas en producción) no son alergias.
const NEGATIVE = new Set(['no', 'ninguna', 'ninguno', 'nada', 'n/a', 'na', 'ningun', 'ningún', 'no tengo', 'no se', 'no sé', 'niega', 'negativo', '-', 'ninguna conocida', 'no conocidas', 'sin alergias']);

function parseAllergens(raw) {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(/[,;\n]/);
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const text = String(item || '').trim();
    const key = text.toLowerCase().replace(/[.!]+$/, '');
    if (text.length < 2 || NEGATIVE.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(text.slice(0, 200));
  }
  return out;
}

module.exports = { parseAllergens };
