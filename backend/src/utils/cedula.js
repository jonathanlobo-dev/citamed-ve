// Cédula venezolana: acepta "V-12.345.678", "v12345678", "E 81234567"... y la deja como { type: 'V', number: '12345678' }.
// Devuelve null si no es válida. El número sin ceros a la izquierda, entre 5 y 10 dígitos.

function parseCedula(input, typeHint) {
  if (input === null || input === undefined) return null;
  const raw = String(input).toUpperCase().replace(/[\s.\-]/g, '');
  const m = raw.match(/^([VE])?(\d{5,10})$/);
  if (!m) return null;
  const type = m[1] || String(typeHint || 'V').toUpperCase();
  if (!['V', 'E'].includes(type)) return null;
  const number = m[2].replace(/^0+/, '');
  if (number.length < 5) return null;
  return { type, number };
}

const formatCedula = (type, number) => (number ? `${type || 'V'}-${number}` : null);

/** Solo los dígitos, para comparar con el SACS (que guarda la cédula sin letra). */
const cedulaDigits = (value) => String(value || '').replace(/\D/g, '').replace(/^0+/, '');

module.exports = { parseCedula, formatCedula, cedulaDigits };
