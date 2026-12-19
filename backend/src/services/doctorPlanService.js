/**
 * doctorPlanService.js - CitaMed
 * Lee el plan y las excepciones de un médico. Sin plan, o con un plan que ya no existe, se trata como Básico.
 */
const {
  DEFAULT_PLAN_ID, isPlanLimitsEnabled, effectiveLimits, limitsAllow, pickValidLimits
} = require('../utils/planAccess');

/** @returns {Promise<{ plan: object|null, overrides: object, limits: object }>} */
async function getPlanContext(userId) {
  const { DoctorProfile, Plan } = require('../models');
  const profile = await DoctorProfile.findOne({ where: { userId }, attributes: ['id', 'planId', 'planOverrides'] });
  // Con suscripciones encendidas: prueba = Pro, pago activo = plan pagado, vencido = Básico. Sin fila: el del perfil.
  const planOverride = await require('./subscriptionService').planOverrideFor(userId);
  const planId = planOverride || profile?.planId || DEFAULT_PLAN_ID;
  let plan = await Plan.findByPk(planId);
  if (!plan && planId !== DEFAULT_PLAN_ID) plan = await Plan.findByPk(DEFAULT_PLAN_ID);
  const overrides = pickValidLimits(profile?.planOverrides);
  return { plan, overrides, limits: effectiveLimits(plan, overrides) };
}

const getEffectiveLimits = async (userId) => (await getPlanContext(userId)).limits;

/** Con los límites apagados todos tienen todo; encendidos, depende del plan del médico. */
async function doctorHasFeature(userId, feature) {
  if (!isPlanLimitsEnabled()) return true;
  return limitsAllow(await getEffectiveLimits(userId), feature);
}

module.exports = { getPlanContext, getEffectiveLimits, doctorHasFeature };
