/**
 * profileCompleteness.js - CitaMed
 * Qué cuenta en el porcentaje del perfil del médico y cuánto suma cada cosa (total 100).
 * La pantalla lista lo que falta con estos mismos pesos.
 */
const PROFILE_ITEMS = [
  { key: 'bio', gain: 10, label: 'Biografía profesional (mínimo 50 caracteres)' },
  { key: 'experienceYears', gain: 5, label: 'Años de experiencia' },
  { key: 'fee', gain: 10, label: 'Tarifa de consulta' },
  { key: 'languages', gain: 5, label: 'Idiomas que habla' },
  { key: 'specialty', gain: 20, label: 'Al menos una especialidad' },
  { key: 'education', gain: 15, label: 'Historial educativo' },
  { key: 'experience', gain: 15, label: 'Experiencia laboral' },
  { key: 'location', gain: 10, label: 'Ubicación del consultorio con dirección y coordenadas' },
  { key: 'schedule', gain: 10, label: 'Horarios de disponibilidad' }
];

/** done = { bio: true, fee: false, ... } */
function scoreProfile(done = {}) {
  const missingItems = PROFILE_ITEMS.filter((item) => !done[item.key]);
  const percentage = 100 - missingItems.reduce((sum, item) => sum + item.gain, 0);
  return {
    percentage,
    missing: missingItems.map((item) => item.label),
    missingItems,
    isComplete: percentage >= 100
  };
}

module.exports = { PROFILE_ITEMS, scoreProfile };
