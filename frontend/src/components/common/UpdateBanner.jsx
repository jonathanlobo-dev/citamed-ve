import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { mainBundleFrom, currentBundle } from '../../utils/appVersion';

// Sin revisión periódica (lección de NeosVet): solo al volver a la app, y como mucho una vez cada 10 min.
const MIN_GAP_MS = 10 * 60 * 1000;

/**
 * "Hay una versión nueva de CitaMed" (QA Nacho 08/12): para quien deja la app abierta por horas.
 * Compara el archivo principal de esta pestaña con el que publica Cloudflare ahora. Es un archivo estático:
 * no pasa por Render, Supabase ni las funciones de Cloudflare, así que no gasta cuota.
 */
export default function UpdateBanner() {
  const [newVersion, setNewVersion] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    const mine = currentBundle();
    if (!mine) return undefined;
    let stopped = false;
    let last = Date.now(); // recién abierta ya es la versión más nueva
    const check = async () => {
      if (stopped || document.visibilityState === 'hidden' || Date.now() - last < MIN_GAP_MS) return;
      last = Date.now();
      try {
        const res = await fetch(`/?v=${Date.now()}`, { cache: 'no-store' });
        const latest = mainBundleFrom(await res.text());
        if (latest && latest !== mine) setNewVersion(true);
      } catch { /* sin conexión: se revisa en la próxima vuelta */ }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { stopped = true; document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  if (!newVersion) return null;

  return (
    <div role="status" className="fixed left-3 right-3 bottom-20 md:bottom-4 md:left-auto md:right-4 md:w-96 z-[90] rounded-2xl bg-[#0D304B] text-white shadow-2xl p-4 flex items-center gap-3">
      <RefreshCw className="w-5 h-5 shrink-0 text-[#00B9A5]" aria-hidden="true" />
      <p className="flex-1 text-sm"><strong className="block">Hay una versión nueva de CitaMed</strong>Actualiza para ver los últimos cambios.</p>
      <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-lg bg-[#00B9A5] px-3 py-2 text-sm font-bold">Actualizar</button>
    </div>
  );
}
