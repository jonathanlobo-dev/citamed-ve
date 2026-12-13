/**
 * planLimitFields.js - CitaMed
 * Campos editables de los límites de un plan (superadmin). Las llaves son las de plans.limits.
 */
export const LIMIT_FIELDS = [
  { key: 'aiActionsPerMonth', label: 'Acciones de IA al mes', type: 'int', min: 0, max: 100000 },
  { key: 'maxAssistants', label: 'Asistentes permitidos (0 oculta Mi asistente)', type: 'int', min: 0, max: 100 },
  { key: 'hasReports', label: 'Reportes del consultorio', type: 'bool' },
  { key: 'hasPublicTheme', label: 'Elegir estilo de la página pública', type: 'bool' }
];

export const DEFAULT_LIMITS_FORM = { aiActionsPerMonth: 30, maxAssistants: 0, hasReports: false, hasPublicTheme: false };

/** Del plan (números y booleanos) al formulario (textos para los campos numéricos). */
export function limitsToForm(limits = {}) {
  const base = { ...DEFAULT_LIMITS_FORM, ...limits };
  return Object.fromEntries(LIMIT_FIELDS.map((f) => [f.key, f.type === 'bool' ? !!base[f.key] : String(base[f.key])]));
}

/** Valida el formulario y lo devuelve listo para enviar. @returns {{ error?: string, limits?: object }} */
export function formToLimits(form) {
  const out = {};
  for (const f of LIMIT_FIELDS) {
    if (f.type === 'bool') { out[f.key] = !!form[f.key]; continue; }
    const raw = String(form[f.key] ?? '').trim();
    const n = Number(raw);
    if (raw === '' || !Number.isInteger(n) || n < f.min || n > f.max) {
      return { error: `${f.label}: escribe un entero entre ${f.min} y ${f.max}.` };
    }
    out[f.key] = n;
  }
  return { limits: out };
}
