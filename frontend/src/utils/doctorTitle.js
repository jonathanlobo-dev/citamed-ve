/**
 * doctorTitle - CitaMed
 * El médico elige "Dr." o "Dra." en su perfil (se guarda como género). Si no eligió, "Dr(a).".
 */
export function doctorTitle(gender) {
  if (gender === 'femenino' || gender === 'female') return 'Dra.';
  if (gender === 'masculino' || gender === 'male') return 'Dr.';
  return 'Dr(a).';
}

/** Género del médico venga como venga el objeto (usuario, perfil con user o fila del directorio). */
export function genderOf(person) {
  return person?.gender || person?.user?.gender || null;
}

/** Valor del selector Dr./Dra. a partir del género guardado ('' si no eligió). */
export function titleChoice(gender) {
  const t = doctorTitle(gender);
  return t === 'Dra.' ? 'dra' : t === 'Dr.' ? 'dr' : '';
}
