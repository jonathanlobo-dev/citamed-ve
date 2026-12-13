/**
 * planLimits.js - CitaMed
 * Lógica pura de los límites del plan del médico (sin React, para poder probarla).
 * Los límites efectivos ya vienen calculados del servidor en GET /doctors/me (plan.limits).
 */

// Con el interruptor apagado, o si no se pudo leer el plan, no se limita nada en pantalla
// (el servidor sigue siendo quien manda).
export const UNLIMITED_LIMITS = Object.freeze({
  aiActionsPerMonth: Infinity,
  maxAssistants: Infinity,
  hasReports: true,
  hasPublicTheme: true
});

export const PLAN_FEATURES = ['assistant', 'reports', 'publicTheme'];

export function featureAllowed(limits, feature) {
  if (!limits) return false;
  switch (feature) {
    case 'assistant': return Number(limits.maxAssistants) > 0;
    case 'reports': return limits.hasReports === true;
    case 'publicTheme': return limits.hasPublicTheme === true;
    default: return true;
  }
}

/**
 * @param {{ enabled: boolean, plan: object|null, failed?: boolean }} input
 * @returns límites que rigen en pantalla
 */
export function resolveLimits({ enabled, plan, failed = false }) {
  if (!enabled || failed) return UNLIMITED_LIMITS;
  return plan?.limits || { aiActionsPerMonth: 0, maxAssistants: 0, hasReports: false, hasPublicTheme: false };
}

export const PLAN_REQUIRED_TEXT = 'Esta función es del plan Pro.';

export function isPlanRequiredError(err) {
  return err?.response?.status === 403 && err?.response?.data?.code === 'PLAN_REQUIRED';
}
