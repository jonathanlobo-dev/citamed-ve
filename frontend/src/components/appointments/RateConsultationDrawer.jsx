/**
 * RateConsultationDrawer - CitaMed
 * Panel lateral para calificar una consulta finalizada (antes el botón llevaba a una ruta inexistente).
 * Usa POST /api/reviews, que exige las cinco calificaciones de 1 a 5.
 */
import { useState, useEffect, useRef } from 'react';
import { Star } from 'lucide-react';
import toast from 'react-hot-toast';
import SideDrawer from '../common/SideDrawer/SideDrawer';
import { createReview } from '../../services/reviewsService';

const FIELDS = [
  ['overallRating', 'Tu experiencia en general'],
  ['punctualityRating', 'Puntualidad'],
  ['treatmentRating', 'Trato'],
  ['clarityRating', 'Claridad de las explicaciones'],
  ['facilitiesRating', 'Consultorio'],
];
const EMPTY = { overallRating: 0, punctualityRating: 0, treatmentRating: 0, clarityRating: 0, facilitiesRating: 0 };

function Stars({ value, onChange, label }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${n} de 5`} className="p-0.5">
          <Star className={`w-7 h-7 ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
        </button>
      ))}
    </div>
  );
}

export default function RateConsultationDrawer({ appointment, onClose, onRated }) {
  const [rates, setRates] = useState(EMPTY);
  const [comment, setComment] = useState('');
  const [recommend, setRecommend] = useState(true);
  const [saving, setSaving] = useState(false);
  const sendingRef = useRef(false); // DEF-21: el estado tarda un render; el ref frena el doble toque al instante

  useEffect(() => {
    if (appointment) { setRates(EMPTY); setComment(''); setRecommend(true); }
  }, [appointment]);

  const complete = FIELDS.every(([k]) => rates[k] > 0);

  const submit = async () => {
    if (!complete || saving || sendingRef.current) return;
    sendingRef.current = true;
    setSaving(true);
    try {
      await createReview({ appointmentId: appointment.id, ...rates, comment: comment.trim() || undefined, wouldRecommend: recommend });
      toast.success('¡Gracias por calificar tu consulta!');
      onRated?.(appointment.id);
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.message || 'No se pudo guardar tu calificación';
      if (err?.response?.status === 409 || /ya existe|ya calificaste/i.test(msg)) { toast('Ya habías calificado esta consulta.'); onRated?.(appointment.id); onClose(); }
      else toast.error(msg);
    } finally {
      sendingRef.current = false;
      setSaving(false);
    }
  };

  const doctor = appointment?.doctor || {};
  return (
    <SideDrawer
      open={Boolean(appointment)}
      onClose={onClose}
      title="Calificar consulta"
      subtitle={`${doctor.firstName || ''} ${doctor.lastName || ''}`.trim()}
    >
      <div className="space-y-4 p-1">
        {FIELDS.map(([k, label]) => (
          <div key={k}>
            <p className="text-sm font-semibold text-slate-700 mb-1">{label}</p>
            <Stars label={label} value={rates[k]} onChange={(n) => setRates((r) => ({ ...r, [k]: n }))} />
          </div>
        ))}
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={recommend} onChange={(e) => setRecommend(e.target.checked)} />
          Recomendaría a este médico
        </label>
        <div>
          <p className="text-sm font-semibold text-slate-700 mb-1">Comentario (opcional)</p>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            rows={3}
            className="w-full rounded-lg border border-slate-300 p-2 text-sm"
            placeholder="Cuéntanos cómo te fue"
          />
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={!complete || saving}
          className="w-full rounded-lg bg-[#0F766E] py-3 font-bold text-white disabled:opacity-50"
        >
          {saving ? 'Guardando...' : complete ? 'Enviar calificación' : 'Marca las estrellas de cada punto'}
        </button>
      </div>
    </SideDrawer>
  );
}
