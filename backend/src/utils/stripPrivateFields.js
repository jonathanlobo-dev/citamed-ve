/**
 * stripPrivateFields.js - CITAMED.VE
 * Las notas privadas del médico (doctorNotes) nunca salen hacia un paciente, venga de la ruta que venga
 * (por ejemplo, la cita completa que devuelve "cancelar"). Se aplica a todas las respuestas JSON de un paciente.
 */
const PRIVATE_FOR_PATIENT = new Set(['doctorNotes', 'doctor_notes']);

// Datos de contacto personales del médico, según el objeto que los contiene. El paciente solo ve el
// WhatsApp del consultorio (whatsappNumber). No se quitan por nombre en todas partes: "phone" también
// es el teléfono del propio paciente o de la clínica.
const DOCTOR_PRIVATE_BY_PARENT = {
  doctor: new Set(['phone', 'email', 'phoneNumber', 'alternatePhoneNumber']),
  doctorProfile: new Set(['phoneNumber', 'alternatePhoneNumber', 'paymentSettings']),
  issuedHeader: new Set(['phoneDisplay'])
};

function strip(value, depth = 0, parentKey = '') {
  if (depth > 12 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => strip(v, depth + 1, parentKey));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (PRIVATE_FOR_PATIENT.has(k)) continue;
    if (DOCTOR_PRIVATE_BY_PARENT[parentKey]?.has(k)) continue;
    out[k] = strip(v, depth + 1, k);
  }
  return out;
}

function stripForPatient(body) {
  if (body === null || typeof body !== 'object') return body;
  // Convierte instancias de Sequelize (toJSON) a objetos planos antes de limpiar
  return strip(JSON.parse(JSON.stringify(body)));
}

// El consultorio que se crea solo al registrarse un médico copió su teléfono y correo personales.
// En las consultas públicas de clínicas solo queda el WhatsApp, que se publica a propósito.
function dropContact(value, depth = 0) {
  if (depth > 12 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => dropContact(v, depth + 1));
  return Object.fromEntries(Object.entries(value)
    .filter(([k]) => k !== 'phone' && k !== 'email')
    .map(([k, v]) => [k, dropContact(v, depth + 1)]));
}

function hidePersonalContact(req, res, next) {
  const json = res.json.bind(res);
  res.json = (body) => json(dropContact(JSON.parse(JSON.stringify(body))));
  next();
}

module.exports = { hidePersonalContact, stripForPatient, PRIVATE_FOR_PATIENT };
