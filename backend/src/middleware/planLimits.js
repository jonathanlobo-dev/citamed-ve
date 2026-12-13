/**
 * planLimits.js - CitaMed
 * Bloquea funciones del plan Pro (asistente, reportes, estilo de página) a médicos cuyos límites no
 * las incluyen. Apagado si no existe PLAN_LIMITS_ENABLED=true. El admin nunca se bloquea y la
 * asistente hereda el plan de su médico (allowAssistant ya la convierte en él antes de llegar aquí;
 * por eso este middleware va DESPUÉS de allowAssistant en las rutas que lo usan).
 */
const {
  PLAN_FEATURE_KEYS,
  isPlanLimitsEnabled,
  canUseFeature,
  planRequiredBody
} = require('../utils/planAccess');

/**
 * @param {'assistant'|'publicTheme'|'reports'} feature
 * @param {{ loadLimits?: Function, isEnabled?: Function }} [deps] para pruebas
 */
function requirePlanFeature(feature, deps = {}) {
  if (!PLAN_FEATURE_KEYS.includes(feature)) {
    throw new Error(`requirePlanFeature: función desconocida "${feature}"`);
  }
  const isEnabled = deps.isEnabled || isPlanLimitsEnabled;
  const loadLimits = deps.loadLimits || ((userId) => require('../services/doctorPlanService').getEffectiveLimits(userId));

  return async function planLimitsMiddleware(req, res, next) {
    try {
      if (!isEnabled() || !req.user) return next();
      const role = req.user.role;
      // Evita consultar la base si no hace falta
      if (role !== 'doctor') return next();
      const limits = await loadLimits(req.user.id);
      if (canUseFeature({ enforced: true, role, limits, feature })) return next();
      return res.status(403).json(planRequiredBody(feature));
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { requirePlanFeature };
