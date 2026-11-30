/**
 * DocumentoCompartido - CITAMED.VE
 * Documento completo abierto desde un enlace compartido (/verificar/CODIGO#k=llave).
 * La llave va después de # para que no quede en los registros de ningún servidor.
 */
import { useEffect, useState } from 'react';
import axios from 'axios';
import { Download, Loader2, ShieldCheck } from 'lucide-react';
import VistaPdf from '../common/VistaPdf';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function DocumentoCompartido({ code, shareKey, title, doctorName, logoUrl, valid }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    let created = null;
    axios.post(`${API_URL}/public/documents/${encodeURIComponent(code)}/pdf`, { key: shareKey }, { responseType: 'blob' })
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
  }, [code, shareKey]);

  return (
    <section className="rounded-2xl overflow-hidden shadow-md border border-slate-200 bg-white mb-6">
      <div className={`flex items-center gap-3 px-4 py-3 text-white ${valid ? 'bg-emerald-700' : 'bg-rose-700'}`}>
        {logoUrl
          ? <img src={logoUrl} alt="" className="h-11 w-11 object-contain bg-white rounded-lg p-1 shrink-0" />
          : <ShieldCheck className="w-6 h-6 shrink-0" />}
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm truncate">{title}{valid ? '' : ' (ANULADO)'}</p>
          <p className="text-xs text-white truncate">{doctorName}</p>
        </div>
        {url && (
          <a href={url} download={`CitaMed-${code}.pdf`} className="inline-flex items-center gap-1.5 bg-white text-slate-800 text-xs font-bold px-3 py-2 rounded-lg shrink-0">
            <Download className="w-4 h-4" /> Descargar
          </a>
        )}
      </div>
      {error ? (
        <p className="p-5 text-sm text-slate-700">{error}</p>
      ) : url ? (
        <VistaPdf url={url} title={title} />
      ) : (
        <p className="flex items-center justify-center gap-2 p-10 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin" /> Abriendo el documento...
        </p>
      )}
    </section>
  );
}

export default DocumentoCompartido;
