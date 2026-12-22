// Asistente y plan del médico: con qué se pregunta y cómo se reconoce el bloqueo.
import { doctorTitle } from './doctorTitle';

/** Vínculo con el que trabaja: el guardado si sigue activo; si no, el primero activo. */
export const actingLink = (links = [], savedId = null) => {
  const active = links.filter((l) => l.status === 'active');
  return active.find((l) => String(l.doctorId) === String(savedId)) || active[0] || null;
};

/** Consulta que la asistente sí puede hacer según sus permisos (el servidor revisa permiso antes que plan). */
export const planProbeUrl = (link) => {
  if (link?.canAgenda) return '/appointments/doctor/today';
  if (link?.canPayments) return '/payments/pending';
  return null;
};

export const isPlanBlock = (error) => error?.response?.status === 403 && error.response.data?.code === 'PLAN_REQUIRED';

export const planBlockText = (doctor) =>
  `El plan de ${doctorTitle(doctor?.gender)} ${doctor?.firstName || ''} ${doctor?.lastName || ''} no incluye asistente o venció. Pídele que lo renueve en "Mi plan" para volver a ver su agenda, la sala y los cobros.`;
