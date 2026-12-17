/**
 * VerificarCodigoPage - CitaMed
 * Página que se imprime bajo el QR de récipes, informes, constancias y recibos
 * (app.citamedve.app/verificar). Quien no puede escanear el QR escribe aquí el código
 * del documento. Antes esa dirección daba "Esta página no existe" (QA 23/11).
 *
 * Diseño REV1 de Nacho (pantalla 07): franja azul "¿Este récipe es real?", botón
 * "Escanear código QR" y el código escrito como segunda opción.
 * El escáner usa el lector de códigos del navegador (BarcodeDetector, en Chrome de
 * Android). Donde no existe (iPhone), la cámara del teléfono ya abre el enlace del QR
 * por sí sola, y eso es lo que se le explica a la persona.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import Navbar from '../../components/common/Navbar/Navbar';
import { codeFromQrText } from './verifyQr';

const canScanHere = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;

export default function VerificarCodigoPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanHint, setScanHint] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const clean = code.trim().replace(/\s+/g, '').toUpperCase();

  const stopScan = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  };

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  useEffect(() => {
    if (!scanning) return undefined;
    let cancelled = false;
    let timer;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const tick = async () => {
          if (cancelled) return;
          try {
            const found = await detector.detect(video);
            const value = found?.[0]?.rawValue;
            const fromQr = value ? codeFromQrText(value) : null;
            if (fromQr) {
              stopScan();
              navigate(`/verificar/${encodeURIComponent(fromQr)}`);
              return;
            }
          } catch { /* cuadro sin código: se sigue mirando */ }
          timer = setTimeout(tick, 300);
        };
        tick();
      } catch {
        if (!cancelled) {
          stopScan();
          setScanHint('No pudimos abrir la cámara. Revisa el permiso o escribe el código.');
        }
      }
    })();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [scanning]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleScan = () => {
    setScanHint('');
    if (canScanHere()) setScanning(true);
    else setScanHint('Abre la cámara de tu teléfono y apunta al QR del documento: el resultado se abre solo.');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (clean) navigate(`/verificar/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-6 pb-7">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#00BFA6]">Verificar documento</p>
          <h1 className="mt-1 text-3xl font-extrabold leading-tight">¿Este récipe es real?</h1>
          <p className="mt-2 text-white/80">Escanea el QR o escribe el código que aparece debajo de él.</p>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-5 py-5">
        <div className="bg-white rounded-2xl shadow-sm p-5">
          {scanning ? (
            <div className="relative overflow-hidden rounded-2xl bg-black">
              <video ref={videoRef} className="w-full aspect-square object-cover" muted playsInline />
              <div className="pointer-events-none absolute inset-10 rounded-2xl border-4 border-[#00BFA6]/80" />
              <button
                type="button"
                onClick={stopScan}
                className="absolute top-3 right-3 rounded-full bg-black/60 p-2 text-white"
                aria-label="Cerrar la cámara"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleScan}
              className="w-full h-14 rounded-2xl bg-[#0F766E] text-white text-lg font-bold flex items-center justify-center gap-2 hover:bg-[#0B5F59]"
            >
              <Search className="w-5 h-5" />
              Escanear código QR
            </button>
          )}
          {scanHint && <p className="mt-3 rounded-xl bg-[#E6F4F1] px-4 py-3 text-sm text-[#0B5F59]">{scanHint}</p>}

          <p className="my-3 text-center text-sm text-slate-500">o escríbelo</p>

          <form onSubmit={handleSubmit} className="space-y-3">
            <label htmlFor="verify-code" className="sr-only">Código del documento</label>
            <input
              id="verify-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="4CD4 5F40 FEBD 1B50"
              autoComplete="off"
              autoCapitalize="characters"
              className="w-full h-14 px-4 rounded-2xl border border-slate-300 font-mono tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-[#00BFA6]"
            />
            <button
              type="submit"
              disabled={!clean}
              className="w-full h-14 rounded-2xl border border-slate-300 bg-white text-lg font-bold text-[#0B2D4A] disabled:opacity-50"
            >
              Verificar
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
