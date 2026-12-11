// Finalizar una consulta sin diagnóstico definitivo (decisión de Jonathan, 11/12/2026).
// El estándar: la evaluación nunca queda en blanco. Si no hay diagnóstico, se registra por qué,
// con el código CIE-10 que corresponde cuando existe.

export const NO_DIAGNOSIS_OPTIONS = [
  {
    id: 'healthy',
    label: 'Control sano',
    hint: 'Examen general sin enfermedad (CIE-10 Z00.0)',
    needsDetail: false
  },
  {
    id: 'presumptive',
    label: 'En estudio',
    hint: 'Diagnóstico presuntivo, pendiente de exámenes o evolución',
    needsDetail: true,
    placeholder: 'Ej: cefalea a descartar migraña, espera resultados de laboratorio'
  },
  {
    id: 'other',
    label: 'Otro motivo',
    hint: 'Sin diagnóstico definitivo por otra razón',
    needsDetail: true,
    placeholder: 'Ej: el paciente no completó la evaluación'
  }
];

/** Texto que queda en la evaluación. Devuelve null si falta el detalle que la opción pide. */
export function noDiagnosisText(optionId, detail = '') {
  const d = String(detail || '').trim();
  if (optionId === 'healthy') return 'Control sano. Examen médico general sin hallazgos de enfermedad (CIE-10 Z00.0).' + (d ? ` ${d}` : '');
  if (optionId === 'presumptive') return d ? `Sin diagnóstico definitivo. En estudio: ${d}` : null;
  if (optionId === 'other') return d ? `Sin diagnóstico definitivo: ${d}` : null;
  return null;
}
