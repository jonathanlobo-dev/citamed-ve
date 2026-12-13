/**
 * PlanFeatureGate - CitaMed
 * Envuelve una pantalla Pro: con el interruptor apagado o con el plan que la incluye muestra la
 * pantalla; si no, el aviso de plan (con el menú del médico para no dejarlo en una página muerta).
 */
import Navbar from './Navbar/Navbar';
import PlanRequiredNotice from './PlanRequiredNotice';
import { usePlanFeature } from '../../hooks/usePlanLimits';

export default function PlanFeatureGate({ feature, title, children }) {
  const { ready, allowed } = usePlanFeature(feature);
  if (!ready) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="flex justify-center pt-24" role="status" aria-label="Cargando">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }
  if (!allowed) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <PlanRequiredNotice title={title} />
      </div>
    );
  }
  return children;
}
