/**
 * AssistantPlanGate.jsx - CitaMed
 * Si el plan del médico no incluye asistente (o venció), la asistente ve una pantalla fija que lo explica,
 * en vez de agendas y cobros "vacíos". Solo informa: el permiso lo sigue decidiendo el servidor.
 */

import { cloneElement, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import assistantService from '../../services/assistantService';
import Navbar from '../common/Navbar/Navbar';
import { doctorTitle } from '../../utils/doctorTitle';
import { actingLink, planProbeUrl, isPlanBlock, planBlockText } from '../../utils/assistantPlan';

const saveActing = (link) => {
  localStorage.setItem('citamed_acting_doctor_id', String(link.doctorId));
  localStorage.setItem('citamed_acting_doctor_permissions', JSON.stringify({
    canAgenda: link.canAgenda, canPayments: link.canPayments, canVoidReceipts: link.canVoidReceipts
  }));
};

/** portal: la página recibe planBlocked y conserva invitaciones y selector de médico. */
export default function AssistantPlanGate({ children, portal = false }) {
  const { user } = useAuth();
  const isAssistant = user?.role === 'assistant';
  const [state, setState] = useState({ checking: isAssistant, blocked: false, link: null, active: [] });

  useEffect(() => {
    if (!isAssistant) return undefined;
    let alive = true;
    (async () => {
      let next = { checking: false, blocked: false, link: null, active: [] };
      try {
        const res = await assistantService.getMyDoctors();
        const links = res.data || [];
        const link = actingLink(links, localStorage.getItem('citamed_acting_doctor_id'));
        next = { ...next, link, active: links.filter((l) => l.status === 'active') };
        const url = planProbeUrl(link);
        if (url) {
          saveActing(link);
          await api.get(url, { silentPlanError: true });
        }
      } catch (error) {
        // Cualquier otro fallo lo muestra la propia pantalla
        next.blocked = isPlanBlock(error);
      }
      if (alive) setState(next);
    })();
    return () => { alive = false; };
  }, [isAssistant]);

  if (!isAssistant) return children;

  if (state.checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  if (portal) return cloneElement(children, { planBlocked: state.blocked });
  if (!state.blocked) return children;
  return <BlockedScreen link={state.link} active={state.active} />;
}

function BlockedScreen({ link, active }) {
  const navigate = useNavigate();
  const change = (id) => {
    const next = active.find((l) => String(l.doctorId) === String(id));
    if (!next) return;
    saveActing(next);
    window.location.reload();
  };
  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />
      <main className="max-w-lg mx-auto px-5 py-10">
        <div className="rounded-2xl bg-white shadow-sm p-6 text-center">
          <Lock className="w-8 h-8 mx-auto text-amber-600" />
          <h1 className="mt-3 text-xl font-extrabold text-[#0B2D4A]">Acceso en pausa</h1>
          <p className="mt-2 text-slate-600">{planBlockText(link?.doctor)}</p>
          {active.length > 1 && (
            <select
              aria-label="Cambiar de médico"
              value={String(link?.doctorId || '')}
              onChange={(e) => change(e.target.value)}
              className="mt-4 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
            >
              {active.map((l) => (
                <option key={l.doctorId} value={String(l.doctorId)}>
                  {doctorTitle(l.doctor?.gender)} {l.doctor?.firstName} {l.doctor?.lastName}
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => navigate('/asistente')} className="mt-4 w-full rounded-xl bg-[#0F766E] py-3 font-bold text-white hover:bg-[#0B5F59]">
            Ir a mi portal
          </button>
        </div>
      </main>
    </div>
  );
}
