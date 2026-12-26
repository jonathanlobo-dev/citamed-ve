/**
 * VistaPdf - CITAMED.VE
 * Muestra un PDF en la página. En computadora usa el visor del navegador; en el celular (Android no tiene
 * visor integrado y iPhone solo muestra la primera hoja) dibuja las hojas con pdf.js, cargado solo en ese caso.
 */
import { useEffect, useRef, useState } from 'react';
import { Loader2, ZoomIn, ZoomOut } from 'lucide-react';

function sinVisor() {
  return navigator.pdfViewerEnabled === false
    || /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function PaginasPdf({ url, title, alto }) {
  const caja = useRef(null);
  const [estado, setEstado] = useState('cargando');
  const [ampliado, setAmpliado] = useState(false);

  useEffect(() => {
    let cancelado = false;
    let task = null;
    const el = caja.current;
    (async () => {
      try {
        // Versión "legacy": funciona también en teléfonos con navegador viejo
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
        if (cancelado) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        task = pdfjs.getDocument(url);
        const doc = await task.promise;
        for (let n = 1; n <= doc.numPages; n++) {
          const pagina = await doc.getPage(n);
          if (cancelado) return;
          const ancho = Math.max(280, el.clientWidth) * Math.min(window.devicePixelRatio || 1, 2) * 2;
          const vista = pagina.getViewport({ scale: ancho / pagina.getViewport({ scale: 1 }).width });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(vista.width);
          canvas.height = Math.floor(vista.height);
          canvas.style.cssText = 'width:100%;height:auto;display:block;background:#fff;margin-bottom:8px';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `${title}, hoja ${n} de ${doc.numPages}`);
          el.appendChild(canvas);
          await pagina.render({ canvasContext: canvas.getContext('2d'), viewport: vista }).promise;
        }
        if (!cancelado) setEstado('listo');
      } catch (err) {
        if (cancelado) return;
        console.error('No se pudo mostrar el PDF:', err);
        setEstado('error');
      }
    })();
    return () => {
      cancelado = true;
      task?.destroy();
      el.replaceChildren();
    };
  }, [url, title]);

  return (
    <div className="bg-slate-200 p-2 overflow-auto" style={alto ? { height: alto } : { maxHeight: '75vh' }}>
      {estado === 'cargando' && (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin" /> Abriendo el documento...
        </p>
      )}
      {estado === 'error' && (
        <p className="py-8 px-4 text-center text-sm text-slate-600">Tu teléfono no pudo mostrarlo aquí. Toca Descargar para abrirlo.</p>
      )}
      {estado === 'listo' && (
        <button
          type="button"
          onClick={() => setAmpliado((a) => !a)}
          className="sticky top-0 left-0 z-10 mb-2 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900/80 text-white text-xs font-semibold"
        >
          {ampliado ? <><ZoomOut className="w-4 h-4" /> Ajustar</> : <><ZoomIn className="w-4 h-4" /> Ampliar</>}
        </button>
      )}
      <div ref={caja} style={{ width: ampliado ? '230%' : '100%' }} />
    </div>
  );
}

/** alto: alto fijo del visor (por ejemplo '100%' a pantalla completa); sin él, 75vh */
function VistaPdf({ url, title, alto }) {
  const [conImagenes] = useState(sinVisor);
  if (conImagenes) return <PaginasPdf url={url} title={title} alto={alto} />;
  return <iframe title={title} src={url} className="w-full bg-white border-0" style={{ height: alto || '75vh' }} />;
}

export default VistaPdf;
