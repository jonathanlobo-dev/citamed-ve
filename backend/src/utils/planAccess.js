/**
 * planAccess.js - CitaMed
 * Límites de cada plan (plans.limits) y excepciones por médico (doctor_profiles.plan_overrides).
 * Funciones puras (sin base de datos) para poder probarlas. El bloqueo real solo ocurre
 * con PLAN_LIMITS_ENABLED=true; apagada, todos los médicos conservan todo.
 *
 * limits: { aiActionsPerMonth: número, maxAssistants: número, hasReports: bool, hasPublicTheme: bool }
 */

// Funciones que se bloquean con requirePlanFeature (la IA se controla por cuota, no por bloqueo)
const PLAN_FEATURE_KEYS = ['assistant', 'publicTheme', 'reports'];
const DEFAULT_PLAN_ID = 'basico';
const PLAN_REQUIRED_MESSAGE = 'Esta función es del plan Pro.';

const LIMIT_DEFS = {
  aiActionsPerMonth: { type: 'int', min: 0, max: 100000, label: 'Acciones de IA al mes' },
  maxAssistants: { type: 'int', min: 0, max: 100, label: 'Asistentes permitidos' },
  hasReports: { type: 'bool', label: 'Reportes del consultorio' },
  hasPublicTheme: { type: 'bool', label: 'Estilo de la página pública' }
};
const LIMIT_KEYS = Object.keys(LIMIT_DEFS);

// Lo que rige si un plan no tiene límites guardados o falta una llave (equivale al Básico)
const DEFAULT_LIMITS = { aiActionsPerMonth: 30, maxAssistants: 0, hasReports: false, hasPublicTheme: false };
const INITIAL_LIMITS = {
  basico: { ...DEFAULT_LIMITS },
  pro: { aiActionsPerMonth: 200, maxAssistants: 2, hasReports: true, hasPublicTheme: true }
};

function isPlanLimitsEnabled(env = process.env) {
  return String(env.PLAN_LIMITS_ENABLED || '').toLowerCase() === 'true';
}

function validLimitValue(key, value) {
  const def = LIMIT_DEFS[key];
  if (!def) return { ok: false };
  if (def.type === 'bool') return typeof value === 'boolean' ? { ok: true, value } : { ok: false };
  if (typeof value === 'boolean' || value === null || (typeof value === 'string' && value.trim() === '')) return { ok: false };
  const n = Number(value);
  return Number.isInteger(n) && n >= def.min && n <= def.max ? { ok: true, value: n } : { ok: false };
}

/** Deja solo llaves conocidas con valores válidos (parcial, sin rellenar). */
function pickValidLimits(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const key of LIMIT_KEYS) {
    if (raw[key] === undefined) continue;
    const r = validLimitValue(key, raw[key]);
    if (r.ok) out[key] = r.value;
  }
  return out;
}

/** Límites completos de un plan; lo que falte o sea inválido toma el valor del Básico. */
function normalizeLimits(raw) {
  return { ...DEFAULT_LIMITS, ...pickValidLimits(raw) };
}

/** Límites que rigen para un médico: plan, pisado por sus excepciones. Sin plan = Básico. */
function effectiveLimits(plan, overrides) {
  return { ...normalizeLimits(plan && plan.limits), ...pickValidLimits(overrides) };
}

/** ¿Estos límites permiten la función? */
function limitsAllow(limits, feature) {
  if (!limits) return false;
  switch (feature) {
    case 'assistant': return Number(limits.maxAssistants) > 0;
    case 'reports': return limits.hasReports === true;
    case 'publicTheme': return limits.hasPublicTheme === true;
    default: return false;
  }
}

/** Forma que se entrega al frontend en GET /api/doctors/me */
function serializeDoctorPlan(plan, overrides) {
  return {
    id: plan ? plan.id : DEFAULT_PLAN_ID,
    name: plan ? plan.name : 'Básico',
    limits: effectiveLimits(plan, overrides),
    overrides: pickValidLimits(overrides)
  };
}

/** @returns {boolean} true = puede seguir */
function canUseFeature({ enforced, role, limits, feature }) {
  if (!enforced) return true;
  if (role === 'admin') return true;
  // Solo se limita al médico (la asistente ya llega convertida en su médico)
  if (role !== 'doctor') return true;
  return limitsAllow(limits, feature);
}

function planRequiredBody(feature) {
  return { success: false, code: 'PLAN_REQUIRED', feature, message: PLAN_REQUIRED_MESSAGE };
}

/** Respuesta al intentar invitar más asistentes de los que permite el plan. */
function assistantLimitBody(max) {
  return {
    success: false,
    code: 'ASSISTANT_LIMIT_REACHED',
    feature: 'assistant',
    message: max === 1
      ? 'Tu plan permite 1 asistente. Revoca la actual o pasa a un plan con más.'
      : `Tu plan permite hasta ${max} asistentes. Revoca alguna o pasa a un plan con más.`
  };
}

/** Mensaje al llegar al tope mensual de IA. proLimit = tope del plan Pro (si no es el suyo). */
function aiQuotaMessage(used, proLimit) {
  const base = `Usaste tus ${used} acciones de IA de este mes.`;
  return Number.isFinite(proLimit) && proLimit > used ? `${base} En el plan Pro tienes ${proLimit}.` : base;
}

/**
 * Valida límites enviados por el admin. Con partial=true (excepciones de un médico) un valor null
 * quita la excepción y las llaves ausentes no se tocan.
 * @returns {{ errors: string[], values: object, removed: string[] }}
 */
function validateLimitsInput(body, { partial = false } = {}) {
  const errors = [];
  const values = {};
  const removed = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Los límites deben ser un objeto.'], values, removed };
  }
  for (const key of Object.keys(body)) {
    if (!LIMIT_DEFS[key]) { errors.push(`Límite desconocido: ${key}.`); continue; }
    if (partial && body[key] === null) { removed.push(key); continue; }
    const r = validLimitValue(key, body[key]);
    if (!r.ok) {
      errors.push(LIMIT_DEFS[key].type === 'bool'
        ? `${LIMIT_DEFS[key].label}: debe ser verdadero o falso.`
        : `${LIMIT_DEFS[key].label}: debe ser un entero entre ${LIMIT_DEFS[key].min} y ${LIMIT_DEFS[key].max}.`);
    } else values[key] = r.value;
  }
  if (!partial) {
    for (const key of LIMIT_KEYS) if (values[key] === undefined && !errors.length) errors.push(`Falta el límite: ${LIMIT_DEFS[key].label}.`);
  }
  return { errors, values, removed };
}

module.exports = {
  PLAN_FEATURE_KEYS, LIMIT_DEFS, LIMIT_KEYS, DEFAULT_LIMITS, INITIAL_LIMITS, DEFAULT_PLAN_ID, PLAN_REQUIRED_MESSAGE,
  isPlanLimitsEnabled, pickValidLimits, normalizeLimits, effectiveLimits, limitsAllow,
  serializeDoctorPlan, canUseFeature, planRequiredBody, assistantLimitBody, aiQuotaMessage, validateLimitsInput
};
