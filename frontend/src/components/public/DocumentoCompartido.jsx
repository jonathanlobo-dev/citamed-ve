/**
 * DocumentoCompartido - CITAMED.VE
 * Documento completo a pantalla completa, igual al impreso, abierto desde el QR del papel o desde un
 * enlace enviado (/verificar/CODIGO#k=llave). Arriba va la marca del consultorio; CitaMed queda abajo,
 * como quien verifica. La llave va después de # para que no quede en los registros de ningún servidor.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Download, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import VistaPdf from '../common/VistaPdf';

const GENERIC_CLINIC = 'Consultorio Médico';

function DocumentoCompartido({ code, shareKey, data, title, apiUrl }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  const [logoFailed, setLogoFailed] = useState(false);

  // El PDF se pide a la vez que los datos del documento, sin esperar por ellos
  useEffect(() => {
    let alive = true;
    let created = null;
    setUrl(null);
    setError(null);
    axios.post(`${apiUrl}/public/documents/${encodeURIComponent(code)}/pdf`, { key: shareKey }, { responseType: 'blob' })
      .then((res) => {
        if (!alive) return;
        created = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
        setUrl(created);
      })
      .catch(async (err) => {
        let message = 'No pudimos abrir el documento. Revisa tu conexión y vuelve a intentarlo.';
        try { message = JSON.parse(await err.response.data.text()).message || message; } catch { /* sin detalle */ }
        if (alive) setError(message);
      });
    return () => {
      alive = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [code, shareKey, apiUrl]);

  const loading = !data;
  const clinic = data?.clinicName && data.clinicName !== GENERIC_CLINIC ? data.clinicName : null;
  const brand = clinic || data?.doctorName || 'CitaMed';
  const logo = data?.logoPath ? apiUrl + data.logoPath : data?.clinicLogoUrl;
  const detail = [title, clinic && data?.doctorName].filter(Boolean).join(' · ');
  const Shield = data?.valid ? ShieldCheck : ShieldAlert;
  const barColor = loading ? 'bg-slate-700' : data.valid ? 'bg-emerald-700' : 'bg-rose-700';

  return (
    <div className="flex h-dvh flex-col bg-slate-200">
      <header className={`flex shrink-0 items-center gap-3 px-3 py-2.5 text-white shadow-md sm:px-5 ${barColor}`}>
        {logo && !logoFailed && (
          <img src={logo} alt="" onError={() => setLogoFailed(true)} className="h-11 w-11 shrink-0 rounded-lg bg-white object-contain p-1" />
        )}
        <div className="min-w-0 flex-1">
          {loading ? (
            <p className="text-sm font-bold">Verificando el documento...</p>
          ) : (
            <>
              <h1 className="truncate text-sm font-bold leading-tight sm:text-base">{brand}</h1>
              <p className="truncate text-xs">{detail}</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs font-bold">
                <Shield className="h-3.5 w-3.5 shrink-0" /> {data.valid ? 'Documento verificado' : 'ANULADO: no tiene validez'}
              </p>
            </>
          )}
        </div>
        {url && (
          <a
            href={url}
            download={`${title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-')}-${code}.pdf`}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
          >
            <Download className="h-4 w-4" /> Descargar
          </a>
        )}
      </header>

      <main className="min-h-0 flex-1">
        {error ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="max-w-sm text-sm text-slate-700">{error}</p>
            <Link to={`/verificar/${encodeURIComponent(code)}`} className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#0B5F59]">
              Ver los datos de verificación
            </Link>
          </div>
        ) : url ? (
          <VistaPdf url={url} title={title} alto="100%" />
        ) : (
          <p className="flex h-full items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin" /> Abriendo el documento...
          </p>
        )}
      </main>

      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-600 sm:px-5">
        <span className="truncate">Verificado por CitaMed</span>
        <Link to={`/verificar/${encodeURIComponent(code)}`} className="shrink-0 py-1.5 font-semibold text-[#0F766E] underline">Ver datos de verificación</Link>
      </footer>
    </div>
  );
}

export default DocumentoCompartido;
