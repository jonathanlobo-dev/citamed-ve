/**
 * MoveAppointmentDrawer - CitaMed
 * El médico o su asistente pasan una cita a otro día u hora libres. La cita queda confirmada
 * y el paciente recibe el aviso con el cambio.
 */
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import SideDrawer from '../common/SideDrawer/SideDrawer';
import appointmentService from '../../services/appointmentService';
import { addDaysYmd, formatTime12, longDayYmd } from '../../utils/appointmentLabels';

const todayCaracas = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());

export default function MoveAppointmentDrawer({ appointment, onClose, onMoved }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [slots, setSlots] = useState(null); // null = cargando
  const [empty, setEmpty] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const today = todayCaracas();
  const current = String(appointment?.appointmentDate || '').slice(0, 10);

  useEffect(() => {
    if (!appointment) return undefined;
    setDate(current > today ? current : today);
    setReason(''); setError('');
    // Puede ir encima del detalle de la cita: Esc cierra solo este panel
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); closeRef.current(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointment]);

  useEffect(() => {
    if (!appointment || !date) return undefined;
    let alive = true;
    setSlots(null); setTime(''); setEmpty('');
    appointmentService.getAvailableSlots(appointment.doctorProfileId, date, appointment.id)
      .then(({ data }) => {
        if (!alive) return;
        setSlots((data.slots || []).filter((s) => s.available));
        setEmpty(data.reason || 'No quedan horarios disponibles en esa fecha.');
      })
      .catch(() => { if (alive) { setSlots([]); setEmpty('No pudimos cargar los horarios. Revisa tu conexión y elige la fecha otra vez.'); } });
    return () => { alive = false; };
  }, [appointment, date, reload]);

  const submit = async (e) => {
    e.preventDefault();
    if (!time || busy) return;
    setBusy(true); setError('');
    try {
      const res = await appointmentService.reschedule(appointment.id, date, time, reason.trim() || undefined);
      toast.success(`Cita movida al ${longDayYmd(date)}, ${formatTime12(time)}. Avisamos al paciente.`);
      onMoved(res.data, date);
    } catch (err) {
      setError(err.response?.data?.message || 'No pudimos mover la cita. Intenta de nuevo.');
      setReload((n) => n + 1); // otro paciente pudo tomar ese horario
    } finally { setBusy(false); }
  };

  const name = `${appointment?.patient?.firstName || ''} ${appointment?.patient?.lastName || ''}`.trim();

  return (
    <SideDrawer
      open={!!appointment}
      onClose={onClose}
      title="Mover cita"
      subtitle={appointment ? `${name}: ${longDayYmd(current)}, ${formatTime12(appointment.appointmentTime)}` : ''}
      footer={
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={busy} className="px-5 py-2.5 text-gray-700 font-medium rounded-xl border border-gray-300 hover:bg-gray-50 transition">Volver</button>
          <button type="submit" form="form-mover" disabled={busy || !time} className="px-5 py-2.5 bg-primary text-white font-semibold rounded-xl hover:bg-primary/90 disabled:opacity-50 transition">
            {busy ? 'Moviendo...' : 'Mover cita'}
          </button>
        </div>
      }
    >
      <form id="form-mover" onSubmit={submit} className="space-y-5">
        <div>
          <label htmlFor="mover-fecha" className="block text-sm font-medium text-gray-700 mb-1">Nuevo día</label>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Día anterior" disabled={date <= today} onClick={() => setDate(addDaysYmd(date, -1))} className="p-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 disabled:opacity-40"><ChevronLeft className="w-5 h-5" /></button>
            <input id="mover-fecha" type="date" min={today} value={date} onChange={(e) => { if (e.target.value) setDate(e.target.value); }} className="flex-1 min-w-0 px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" />
            <button type="button" aria-label="Día siguiente" onClick={() => setDate(addDaysYmd(date, 1))} className="p-2.5 rounded-xl border border-gray-300 hover:bg-gray-50"><ChevronRight className="w-5 h-5" /></button>
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">Horarios libres del {longDayYmd(date)}</p>
          {slots === null && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Buscando horarios...</p>}
          {slots?.length === 0 && <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">{empty}</p>}
          {slots?.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {slots.map((s) => (
                <button key={s.start} type="button" aria-pressed={time === s.start} onClick={() => setTime(s.start)}
                  className={`py-2.5 rounded-xl border text-sm font-semibold transition ${time === s.start ? 'bg-[#0F766E] border-[#0F766E] text-white' : 'border-gray-300 text-[#0B2D4A] hover:border-[#0F766E]'}`}>
                  {formatTime12(s.start)}
                </button>
              ))}
            </div>
          )}
        </div>

        <label className="block">
          <span className="block text-sm font-medium text-gray-700 mb-1">Motivo (opcional, lo verá el paciente)</span>
          <textarea rows={2} maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none" />
        </label>

        <p className="text-sm text-gray-600">La cita queda confirmada en el nuevo horario y el paciente recibe un aviso en CitaMed. Si no usa la aplicación, avísale con el botón de WhatsApp de la cita.</p>
        {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      </form>
    </SideDrawer>
  );
}
