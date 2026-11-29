/**
 * Lógica pura del indicador `hasSchedule` (el médico tiene al menos un bloque activo en doctor_availability).
 * Sirve para que el paciente no quede sin salida cuando un médico aún no publicó horarios.
 */

// true si hay al menos un bloque activo (isActive no definido cuenta como activo)
function hasActiveBlock(blocks) {
  return Array.isArray(blocks) && blocks.some((b) => b && b.isActive !== false);
}

// Agrega hasSchedule a cada fila usando un Set con los ids de perfil que tienen horario.
// idKey: nombre de la propiedad que trae el id del perfil en cada fila.
function withHasSchedule(rows, profileIdsWithSchedule, idKey = 'doctor_profile_id') {
  const set = profileIdsWithSchedule instanceof Set ? profileIdsWithSchedule : new Set(profileIdsWithSchedule || []);
  return (rows || []).map((row) => ({ ...row, hasSchedule: set.has(Number(row[idKey])) }));
}

module.exports = { hasActiveBlock, withHasSchedule };
