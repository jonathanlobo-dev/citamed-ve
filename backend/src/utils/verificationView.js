/**
 * Lógica pura de cómo se reporta el estado de verificación al médico.
 * Un perfil 'unverified' con una solicitud activa ya está en revisión: se reporta 'pending'
 * para que la pantalla no lo deje sin salida ni sin explicación.
 */
function effectiveVerificationStatus(profileStatus, hasActiveRequest) {
  if (hasActiveRequest && (!profileStatus || profileStatus === 'unverified')) return 'pending';
  return profileStatus;
}

module.exports = { effectiveVerificationStatus };
