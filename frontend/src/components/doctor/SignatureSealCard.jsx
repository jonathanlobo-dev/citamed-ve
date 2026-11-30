/**
 * SignatureSealCard - CITAMED.VE
 * Logo, firma y sello del médico, opcionales. Se imprimen en los récipes y documentos que emita desde que los sube.
 */

import { useEffect, useRef, useState } from 'react';
import { PenLine, Loader2, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import doctorSignatureService from '../../services/doctorSignatureService';
import { prepareSignatureImage } from '../../utils/signatureImage';
import { confirmar } from '../common/confirmar';

const KINDS = [
  { kind: 'logo', label: 'Logo', the: 'el logo', saved: 'Logo guardado', removed: 'Logo quitado' },
  { kind: 'signature', label: 'Firma', the: 'la firma', saved: 'Firma guardada', removed: 'Firma quitada' },
  { kind: 'seal', label: 'Sello', the: 'el sello', saved: 'Sello guardado', removed: 'Sello quitado' }
];

function SignatureSealCard() {
  const [images, setImages] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(null);
  const inputs = useRef({});

  useEffect(() => {
    let alive = true;
    doctorSignatureService.getMine()
      .then((res) => alive && setImages(res.data))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, []);

  const run = async (kind, action, done) => {
    setBusy(kind);
    try {
      const res = await action();
      setImages(res.data);
      toast.success(done);
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || err.message || 'No se pudo guardar');
    } finally {
      setBusy(null);
    }
  };

  const handleFile = ({ kind, saved }, event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    run(kind, async () => doctorSignatureService.save(kind, await prepareSignatureImage(file, { keepBackground: kind === 'logo' })), saved);
  };

  const handleRemove = async ({ kind, the, removed }) => {
    const ok = await confirmar({
      titulo: `¿Quitar ${the}?`,
      mensaje: 'Dejará de salir en lo que emitas desde ahora. Los récipes y documentos ya emitidos no cambian.',
      aceptar: 'Quitar',
      peligro: true
    });
    if (ok) run(kind, () => doctorSignatureService.remove(kind), removed);
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
        <PenLine className="w-5 h-5 text-teal-600" />
        Logo, firma y sello
        <span className="text-xs font-medium text-gray-500">(opcional)</span>
      </h3>
      <p className="text-sm text-gray-500 mt-1 mb-4">
        Salen en los récipes y documentos que emitas desde ahora. Para la firma y el sello usa una foto sobre papel blanco: quitamos el fondo y la recortamos. El logo, tuyo o de tu consultorio, también se ve al enviar por WhatsApp.
      </p>

      {failed ? (
        <p className="text-sm text-red-600">No pudimos cargar tus imágenes. Recarga la página.</p>
      ) : (
        <div className="space-y-4">
          {KINDS.map((item) => {
            const { kind, label } = item;
            const working = busy === kind;
            const image = images?.[kind];
            return (
              <div key={kind}>
                <p className="text-sm font-medium text-gray-700 mb-1.5">{label}</p>
                <div className="h-24 rounded-xl border-2 border-dashed border-gray-200 bg-white flex items-center justify-center p-2">
                  {working || !images ? (
                    <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
                  ) : image ? (
                    <img src={image} alt={label} className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-sm text-gray-400">Sin {label.toLowerCase()}</span>
                  )}
                </div>
                <input
                  ref={(el) => { inputs.current[kind] = el; }}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  aria-label={`Subir ${label.toLowerCase()}`}
                  onChange={(e) => handleFile(item, e)}
                />
                <div className="flex gap-4 mt-2">
                  <button
                    type="button"
                    disabled={!!busy || !images}
                    onClick={() => inputs.current[kind]?.click()}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:underline disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" /> {image ? 'Cambiar' : 'Subir'}
                  </button>
                  {image && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => handleRemove(item)}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-red-600 hover:underline disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" /> Quitar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default SignatureSealCard;
