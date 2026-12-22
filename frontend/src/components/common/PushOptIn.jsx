import { useEffect, useState } from 'react';
import { BellRing, BellOff } from 'lucide-react';
import { pushSupported, pushBlocked, unblockSteps, isIosWithoutInstall, getPushConfig, currentSubscription, enablePush, disablePush, sendTestPush } from '../../services/pushService';

/** Botón para recibir avisos del turno aunque CitaMed esté cerrada. Se oculta si el servidor no los tiene. */
const PushOptIn = ({ className = '', hideIosHint = false }) => {
  const [state, setState] = useState('loading'); // loading | hidden | ios | blocked | off | on
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const cfg = await getPushConfig();
        if (!cfg.enabled) return alive && setState('hidden');
        if (isIosWithoutInstall()) return alive && setState('ios');
        if (!pushSupported()) return alive && setState('hidden');
        if (pushBlocked()) return alive && setState('blocked');
        const sub = await currentSubscription();
        if (alive) setState(sub && Notification.permission === 'granted' ? 'on' : 'off');
      } catch { if (alive) setState('hidden'); }
    };
    check();
    // Al volver de Ajustes se revisa de nuevo, sin tener que recargar
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { alive = false; document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  if (state === 'loading' || state === 'hidden') return null;

  if (state === 'ios' && hideIosHint) return null;
  if (state === 'ios') {
    return (
      <div className={`rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 ${className}`}>
        <p className="font-semibold flex items-center gap-2"><BellRing className="w-4 h-4" /> Recibe los avisos en tu iPhone</p>
        <p className="mt-1 text-xs">En iPhone, primero instala CitaMed: toca Compartir y luego "Agregar a inicio". Ábrela desde ese ícono y activa los avisos aquí.</p>
      </div>
    );
  }

  if (state === 'blocked') {
    return (
      <div className={`rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 ${className}`}>
        <p className="font-semibold flex items-center gap-2"><BellOff className="w-4 h-4 shrink-0" /> Los avisos están bloqueados en este equipo</p>
        <p className="mt-1 text-xs">CitaMed no puede volver a preguntarte. Para activarlos:</p>
        <ol className="mt-1 list-decimal pl-5 text-xs space-y-0.5">
          {unblockSteps().map((step) => <li key={step}>{step}</li>)}
        </ol>
      </div>
    );
  }

  const on = state === 'on';
  const toggle = async () => {
    setBusy(true); setMsg('');
    try {
      if (on) { await disablePush(); setState('off'); setMsg('Avisos desactivados en este teléfono.'); }
      else { await enablePush(); setState('on'); await sendTestPush().catch(() => {}); setMsg('Listo. Te llegará un aviso de prueba.'); }
    } catch (e) {
      if (e?.blocked) setState('blocked');
      setMsg(e?.message || 'No se pudo cambiar los avisos.'); }
    finally { setBusy(false); }
  };

  return (
    <div className={`rounded-xl border p-3 text-sm ${on ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'} ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-semibold">
          {on ? <BellRing className="w-4 h-4 shrink-0" /> : <BellOff className="w-4 h-4 shrink-0" />}
          {on ? 'Avisos activos en este teléfono, aunque cierres CitaMed' : 'Activa los avisos en este teléfono para recibirlos aunque cierres CitaMed'}
        </p>
        <button type="button" onClick={toggle} disabled={busy}
          className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold ${on ? 'border border-emerald-300 bg-white text-emerald-800' : 'bg-[#0F766E] text-white'} disabled:opacity-60`}>
          {busy ? '...' : on ? 'Desactivar' : 'Activar avisos'}
        </button>
      </div>
      {msg && <p className="mt-2 text-xs" role="status">{msg}</p>}
    </div>
  );
};

export default PushOptIn;
