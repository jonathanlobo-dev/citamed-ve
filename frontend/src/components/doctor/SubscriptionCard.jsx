/**
 * SubscriptionCard - CitaMed
 * Tarjeta del inicio del médico con los días que quedan de prueba o plan (ámbar con 3 o menos) y, vencido,
 * el aviso de que conserva pacientes e historias. No muestra nada con el interruptor apagado ni a cuentas anteriores.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Hourglass } from 'lucide-react';
import { FEATURES } from '../../config/features';
import { getMySubscription } from '../../services/subscriptionService';
import { subscriptionNotice, NOTICE_TONES } from '../../utils/subscriptionUi';

export default function SubscriptionCard() {
  const [sub, setSub] = useState(null);
  useEffect(() => {
    if (!FEATURES.subscriptions) return undefined;
    let alive = true;
    getMySubscription().then((s) => { if (alive) setSub(s); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const notice = FEATURES.subscriptions ? subscriptionNotice(sub) : null;
  if (!notice) return null;
  return (
    <section className={`rounded-2xl border p-4 flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-3 ${NOTICE_TONES[notice.tone]}`}>
      <span className="w-12 h-12 rounded-xl bg-white text-[#0F766E] flex items-center justify-center shrink-0"><Hourglass className="w-6 h-6" /></span>
      <span className="flex-1 min-w-[180px]">
        <span className="block font-bold text-[#0B2D4A]">{notice.title}</span>
        {notice.text && <span className="block text-sm text-slate-600">{notice.text}</span>}
      </span>
      <Link to="/medico/plan" className="w-full sm:w-auto text-center shrink-0 rounded-full bg-[#0F766E] px-4 py-2 text-sm font-bold text-white">{notice.action}</Link>
    </section>
  );
}
