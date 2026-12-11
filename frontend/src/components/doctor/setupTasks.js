/**
 * Tareas de la tarjeta "Prepara tu consultorio" - CITAMED.VE
 */

const NEEDS_DOCUMENTS = ['unverified', 'rejected', 'documents_incomplete'];

export function buildSetupTasks(profile, { onSharePublicPage } = {}) {
  if (!profile) return [];
  const availability = Array.isArray(profile.availability) ? profile.availability : [];
  return [
    {
      id: 'documents',
      label: 'Completa tu verificación',
      hint: 'Confirmamos tu MPPS en el SACS. Solo si no coincide te pedimos título, MPPS y cédula.',
      done: profile.isVerified === true || !NEEDS_DOCUMENTS.includes(profile.verificationStatus),
      to: '/medico/verificacion'
    },
    {
      id: 'cedula',
      label: 'Agrega tu cédula',
      hint: 'La comparamos con el SACS. Es privada: no se publica.',
      done: profile.hasCedula !== false,
      to: '/medico/verificacion'
    },
    {
      id: 'title',
      label: 'Elige cómo quieres que te llamen',
      hint: 'Dr. o Dra. Mientras no elijas, aparecerás como Dr(a).',
      done: ['masculino', 'femenino'].includes(profile.user?.gender || profile.gender),
      to: '/medico/perfil/editar?tab=info'
    },
    {
      id: 'location',
      label: 'Agrega la dirección de tu consultorio',
      hint: 'Para que tus pacientes sepan a dónde ir.',
      done: Boolean(profile.clinicAddress && String(profile.clinicAddress).trim()),
      to: '/medico/perfil/editar?tab=location'
    },
    {
      id: 'schedule',
      label: 'Configura tus horarios',
      hint: 'Los pacientes solo pueden agendar en los horarios que publiques.',
      done: availability.some((a) => a.isActive !== false),
      to: '/medico/agenda?tab=availability'
    },
    {
      id: 'price',
      label: 'Define el precio de tu consulta',
      hint: 'Se muestra en tu perfil y se usa en los cobros.',
      done: Number(profile.consultationFee) > 0,
      to: '/medico/perfil/editar?tab=services'
    },
    {
      id: 'payments',
      label: 'Indica cómo te pagan',
      hint: 'Pago Móvil, transferencia, Zelle o efectivo. Se muestra al paciente al pagar.',
      done: Object.values(profile.paymentSettings || {}).some((m) => m && m.enabled),
      to: '/medico/cobros'
    },
    {
      id: 'photo',
      label: 'Sube tu foto de perfil',
      hint: 'Los perfiles con foto inspiran más confianza.',
      done: Boolean(profile.profilePhoto),
      to: '/medico/perfil/editar?tab=info'
    },
    {
      id: 'share',
      label: 'Comparte tu página pública',
      // El enlace se crea al guardar el perfil por primera vez: antes de eso no hay nada que compartir
      hint: profile.publicSlug
        ? 'Envía tu enlace por WhatsApp para recibir citas.'
        : 'Tu enlace se crea al guardar tu perfil por primera vez.',
      done: false,
      optional: true,
      ...(profile.publicSlug ? { onClick: onSharePublicPage } : { to: '/medico/perfil/editar?tab=info' })
    }
  ];
}
