/**
 * doctorTitle - CitaMed
 * El médico elige "Dr." o "Dra." (se guarda en users.gender). Si no eligió, "Dr(a).".
 */
function doctorTitle(gender) {
  if (gender === 'femenino' || gender === 'female') return 'Dra.';
  if (gender === 'masculino' || gender === 'male') return 'Dr.';
  return 'Dr(a).';
}

/** "Dra. Ana Pérez" a partir de un usuario o perfil con gender, firstName y lastName. */
function doctorFullName(person, fallbackGender) {
  if (!person) return '';
  const g = person.gender || person.user?.gender || fallbackGender;
  return `${doctorTitle(g)} ${person.firstName || ''} ${person.lastName || ''}`.replace(/\s+/g, ' ').trim();
}

module.exports = { doctorTitle, doctorFullName };
