/**
 * verificationSteps.js - CITAMED.VE
 * Decide los 3 pasos de progreso de la verificación del médico. Lógica pura (sin pantalla).
 * Nunca expone datos del SACS más allá del estado (el nombre que devuelva el SACS puede ser de otra persona).
 */

const SACS_NOT_CONFIRMED = ['name_mismatch', 'not_doctor', 'not_found', 'invalid', 'cedula_mismatch'];

// Estado real que se muestra: un perfil sin verificar con solicitud activa ya está en revisión
export function effectiveStatus(status) {
  const raw = status?.status || 'unverified';
  if (raw === 'unverified' && status?.activeRequest) return 'pending';
  return raw;
}

export function getSacsStep(sacsStatus) {
  if (sacsStatus === 'match') return { state: 'done', text: 'Coincide con el SACS' };
  if (sacsStatus === 'cedula_review') return { state: 'current', text: 'Tu cédula coincide con el SACS; nuestro equipo revisa el resto de tus datos' };
  if (SACS_NOT_CONFIRMED.includes(sacsStatus)) {
    return { state: 'warning', text: 'No pudimos confirmarlo: sube tus documentos o espera la revisión manual' };
  }
  return { state: 'waiting', text: 'Pendiente: lo consultaremos al revisar tu solicitud' };
}

export function getReviewStep(status) {
  const eff = effectiveStatus(status);
  if (eff === 'approved' || status?.isVerified === true) return { state: 'done', text: 'Aprobado' };
  if (eff === 'rejected') {
    return { state: 'error', text: status?.rejectionReason ? `Rechazado: ${status.rejectionReason}` : 'Rechazado' };
  }
  if (eff === 'pending' || eff === 'documents_incomplete') return { state: 'current', text: 'En curso' };
  return { state: 'waiting', text: 'Aún no has enviado tu solicitud' };
}

export function getVerificationSteps(status) {
  const approved = effectiveStatus(status) === 'approved' || status?.isVerified === true;
  const sacs = getSacsStep(status?.sacs?.status);
  return [
    { key: 'received', title: 'Registro recibido', state: 'done', text: 'Listo' },
    // Si el equipo ya lo aprobó, el SACS deja de ser un aviso: la revisión manual lo cubrió
    { key: 'sacs', title: 'Consulta de tu MPPS en el SACS', ...(approved && sacs.state !== 'done' ? { state: 'done', text: 'Confirmado en la revisión del equipo' } : sacs) },
    { key: 'review', title: 'Revisión del equipo de CitaMed', ...getReviewStep(status) }
  ];
}

// Se puede pedir la verificación solo sin solicitud activa y si el servidor lo permite
export function canRequestVerification(status) {
  return status?.canSubmitVerification === true && !status?.activeRequest;
}
