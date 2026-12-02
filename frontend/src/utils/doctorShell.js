// Pantallas que llevan el marco del médico (DoctorShell): todo /medico salvo la consulta,
// que es página completa, y Mi cuenta
export function usesDoctorShell(pathname, role) {
  if (role !== 'doctor') return false;
  if (pathname.startsWith('/medico/consulta')) return false;
  return pathname.startsWith('/medico') || pathname === '/cuenta';
}
