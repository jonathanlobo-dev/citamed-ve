/**
 * Cédula del médico - CitaMed
 * Se pide una vez (también a los ya verificados que no la dieron). Es privada: solo la ven el médico y el admin.
 * Se compara con la cédula que guarda el SACS para el MPPS del médico.
 */
import { useState } from 'react';
import { IdCard, Check, Loader2, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';

export default function CedulaCard({ cedula, editable, onSaved }) {
  const [type, setType] = useState('V');
  const [number, setNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async (e) => {
    e.preventDefault();
    const digits = number.replace(/\D/g, '');
    if (digits.length < 5 || digits.length > 10) {
      setError('Escribe tu cédula, solo números (ej. 12345678)');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.put('/kyc/cedula', { cedulaType: type, cedula: digits });
      toast.success('Cédula guardada');
      setNumber('');
      onSaved?.();
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo guardar la cédula');
    } finally {
      setSaving(false);
    }
  };

  if (cedula) {
    return (
      <div className="mb-6 bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-4">
        <span className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <Check className="w-5 h-5" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-[#0D304B]">Tu cédula: {cedula}</p>
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <Lock className="w-3 h-3" /> Privada. No aparece en tu página ni en el directorio.
            {!editable && ' Para cambiarla escribe a soporte.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="mb-6 bg-white border border-amber-200 rounded-xl p-5" aria-label="Tu cédula">
      <div className="flex items-start gap-3 mb-3">
        <span className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <IdCard className="w-5 h-5" />
        </span>
        <div>
          <h3 className="font-semibold text-[#0D304B]">Agrega tu cédula</h3>
          <p className="text-sm text-slate-600">
            La comparamos con tu registro en el SACS para confirmar que el MPPS es tuyo. Es privada: no se publica.
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <select
          aria-label="Tipo de cédula"
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="px-3 py-2.5 border border-slate-300 rounded-lg"
        >
          <option value="V">V</option>
          <option value="E">E</option>
        </select>
        <input
          aria-label="Número de cédula"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={number}
          onChange={(e) => setNumber(e.target.value.replace(/[^\d.]/g, ''))}
          placeholder="Ej: 12345678"
          className="flex-1 min-w-0 px-3 py-2.5 border border-slate-300 rounded-lg"
        />
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2.5 rounded-lg bg-[#00B9A5] text-white font-semibold text-sm disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Guardar
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </form>
  );
}
