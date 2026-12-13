/**
 * PlanRequiredNotice - CitaMed
 * Aviso "Esta función es del plan Pro" con enlace para ver los planes. Se usa en lugar de una
 * pantalla rota cuando un médico del plan Básico entra por enlace directo a una función Pro.
 */
import { Lock } from 'lucide-react';
import { landingOrigin } from '../../config/appUrl';
import { PLAN_REQUIRED_TEXT } from '../../utils/planLimits';

export function plansUrl() {
  const landing = landingOrigin();
  return `${landing || ''}/#planes`;
}

export default function PlanRequiredNotice({ title }) {
  return (
    <main className="max-w-xl mx-auto px-4 pt-16 pb-16">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-xs" role="status">
        <div className="mx-auto w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mb-4">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        {title && <p className="text-sm font-semibold text-slate-500 mb-1">{title}</p>}
        <h1 className="text-xl font-bold text-slate-900">{PLAN_REQUIRED_TEXT}</h1>
        <p className="text-sm text-slate-600 mt-2">Tu plan actual no la incluye. Mira lo que trae cada plan.</p>
        <a href={plansUrl()} className="inline-flex mt-5 px-5 py-2.5 rounded-xl bg-primary text-white font-semibold hover:opacity-90">
          Ver planes
        </a>
      </div>
    </main>
  );
}
