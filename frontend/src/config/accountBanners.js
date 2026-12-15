/**
 * accountBanners.js - CITAMED.VE
 * Decide qué avisos fijos ve la persona arriba de la pantalla: correo sin verificar y, para
 * médicos, verificación profesional pendiente. Lógica pura para poder probarla sin pantalla.
 */

// Pantallas donde un aviso estorba (acceso, registro, verificación, páginas públicas)
const HIDE_ON = [/^\/$/, /^\/(terminos|privacidad|codigo-etica)$/, /^\/login/, /^\/registro/, /^\/forgot-password/, /^\/reset-password/, /^\/verificar/, /^\/activar-asistente/, /^\/cita\//];

// El aviso de correo sin verificar sale solo en el inicio y en Mi cuenta (diseño REV1, 15/12)
const EMAIL_ON = [/^\/dashboard$/, /^\/medico\/dashboard$/, /^\/cuenta/];

const DOCTOR_STATUS_TEXT = {
  rejected: 'Tu verificación profesional fue rechazada. Revisa el motivo y vuelve a enviar tu solicitud.',
  documents_incomplete: 'No pudimos confirmar tu MPPS en el SACS: sube tu título, certificado MPPS y cédula para que nuestro equipo lo revise a mano.',
  pending: 'Estamos revisando tu verificación (consultamos tu MPPS en el SACS). Mientras tanto puedes preparar tu consultorio, pero aún no puedes atender, emitir documentos ni cobrar.',
  unverified: 'Revisa el estado de tu verificación: consultamos tu MPPS en el SACS y, si hace falta, te pediremos documentos. Mientras tanto puedes preparar tu consultorio, pero aún no puedes atender, emitir documentos ni cobrar.'
};

export function getAccountBanners(user, pathname = '/') {
  if (!user || HIDE_ON.some((re) => re.test(pathname))) return [];
  const banners = [];

  // emailVerified === undefined es una sesión guardada de antes: se espera a refrescarla, no se asusta a nadie
  if (['patient', 'doctor', 'provider'].includes(user.role) && user.emailVerified === false && EMAIL_ON.some((re) => re.test(pathname))) {
    banners.push({
      key: 'email',
      tone: 'warning',
      text: `Verifica tu correo (${user.email}) para poder recuperar tu clave y recibir avisos.`,
      actionLabel: 'Verificar ahora',
      to: `/verificar/email?returnTo=${encodeURIComponent(pathname)}`
    });
  }

  // En el panel no: ahí la tarjeta Verificación profesional muestra el mismo estado
  if (user.role === 'doctor' && user.profile && user.profile.isVerified !== true && pathname !== '/medico/dashboard') {
    const status = user.profile.verificationStatus || 'unverified';
    banners.push({
      key: 'doctor',
      tone: status === 'rejected' ? 'danger' : 'info',
      text: DOCTOR_STATUS_TEXT[status] || DOCTOR_STATUS_TEXT.unverified,
      actionLabel: status === 'pending' ? 'Ver estado' : status === 'unverified' ? 'Ver verificación' : 'Subir documentos',
      to: '/medico/verificacion'
    });
  }

  return banners;
}
