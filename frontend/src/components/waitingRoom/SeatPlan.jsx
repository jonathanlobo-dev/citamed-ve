/**
 * SeatPlan - CitaMed
 * Sala de espera del paciente, diseño REV1 de Nacho (15/12/2026): turno grande arriba,
 * planta en vectores (SalaPlanta) con tu silla en turquesa y el camino a la puerta,
 * aviso ámbar si el médico no ha abierto o está en pausa, y la pantalla «¡Es tu turno!».
 * La planta representa tu lugar en la fila, no la forma real del consultorio.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, CalendarDays, MapPin, DoorOpen } from 'lucide-react';
import SalaPlanta from './SalaPlanta';
import { shortName } from './seatLayout';

const NAVY = '#0B2D4A';
const DEEP = '#061829';

/** Sillas a dibujar: mínimo 20, en filas de 5, y siempre cabe tu silla. */
export function seatCount(position, total) {
  const need = Math.max(20, Number(total) || 0, Number(position) || 0);
  return Math.min(60, Math.ceil(need / 5) * 5);
}

/** Vibración y sonido suave al ser llamado (el iPhone no permite vibrar desde la web). */
function announceTurn() {
  try { if (navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch { /* sin vibración */ }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + i * 0.25 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.25 + 0.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.25);
      osc.stop(ctx.currentTime + i * 0.25 + 0.45);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* sin sonido */ }
}

function Legend() {
  const item = (box, text) => (
    <span className="inline-flex items-center gap-1.5">{box}{text}</span>
  );
  return (
    <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 mt-3 text-xs text-slate-300">
      {item(<span className="w-3.5 h-3.5 rounded-[3px] bg-[#00BFA6]" />, 'Tú')}
      {item(<span className="w-3.5 h-3.5 rounded-[3px] bg-[#2C5F8A]" />, 'Ocupada')}
      {item(<span className="w-3.5 h-3.5 rounded-[3px] border border-white/50" />, 'Libre')}
      {item(<span className="text-[#00BFA6] font-black tracking-widest">···</span>, 'Tu camino')}
    </div>
  );
}

export default function SeatPlan({
  position, total, called: calledProp, inConsultation, arrived, patientName, estimatedTime,
  onArrive, presence = 'attending', opensAt = null, doctorName = '', preview = false, appointmentLink = '/paciente/mis-citas',
}) {
  const [sending, setSending] = useState(false);
  const [goingIn, setGoingIn] = useState(false);
  const called = Boolean(calledProp) && !inConsultation;
  const name = shortName(patientName);
  const pos = Number(position) || 0;
  const ahead = Math.max(0, pos - 1);
  const totalSillas = seatCount(pos, total);
  const occupied = Math.min(totalSillas, Math.max(Number(total) || 0, pos));
  const ocupadas = Array.from({ length: occupied }, (_, i) => i + 1).filter((n) => n !== pos);
  // En la planta cabe «Dr. Apellido»; el nombre completo va en el encabezado
  const parts = String(doctorName).trim().split(/\s+/);
  const planName = parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : doctorName;
  const estadoMedico = presence === 'attending' ? 'atendiendo' : presence === 'paused' ? 'pausa' : 'cerrado';

  // Aviso al pasar a «¡Es tu turno!» (solo una vez por llamado)
  const wasCalled = useRef(called);
  useEffect(() => {
    if (called && !wasCalled.current) announceTurn();
    wasCalled.current = called;
  }, [called]);

  const arrive = async () => {
    if (!onArrive || sending) return;
    // Llamado y ya había llegado: el médico ya tiene su llegada; solo se confirma en pantalla
    if (called && arrived) { setGoingIn(true); return; }
    setSending(true);
    try { await onArrive(); if (called) setGoingIn(true); } finally { setSending(false); }
  };

  let headline;
  if (inConsultation) headline = 'Estás en consulta';
  else if (called) headline = `¡Es tu turno${name ? `, ${name}` : ''}!`;
  else if (ahead === 0) headline = '¡Eres el siguiente!';
  else headline = ahead === 1 ? 'Tienes 1 persona delante' : `Tienes ${ahead} personas delante`;

  let subline;
  if (inConsultation) subline = 'El médico te está atendiendo.';
  else if (called) subline = `${doctorName || 'El médico'} te espera en el consultorio.`;
  else subline = `${ahead === 0 ? 'Prepárate, sigues tú' : 'Te avisaremos cuando sea tu turno'}${estimatedTime ? ` · entrada ≈ ${estimatedTime}` : ''}`;

  return (
    <section className="mb-6 space-y-3" aria-label="Tu lugar en la sala de espera">
      {/* Turno grande arriba */}
      <div className="rounded-2xl p-5 text-white" style={{ background: called ? '#0F766E' : NAVY }}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-bold tracking-[0.18em] text-[#00BFA6] uppercase truncate" style={called ? { color: '#CCFBF1' } : undefined}>
            Sala de espera{doctorName ? ` · ${doctorName}` : ''}
          </p>
          {!preview && (
            <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> En vivo
            </span>
          )}
        </div>
        <div className="mt-4 flex items-center gap-4">
          <div className={`shrink-0 w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex flex-col items-center justify-center ${called ? 'bg-white text-[#0F766E]' : 'bg-[#00BFA6] text-[#061829]'}`}>
            {called ? <DoorOpen className="w-10 h-10" /> : (
              <>
                <span className="text-[11px] font-extrabold tracking-wide">TURNO</span>
                <strong className="text-4xl sm:text-5xl font-black leading-none">{pos > 0 ? pos : '-'}</strong>
              </>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">{headline}</h2>
            <p className="mt-1 text-base sm:text-lg text-white/85">{subline}</p>
          </div>
        </div>
      </div>

      {/* Botón para avisar al médico (diseño REV1: «Ya llegué» antes y «Voy entrando» al ser llamado) */}
      {onArrive && !inConsultation && (!arrived || called) && (
        <button
          type="button"
          onClick={arrive}
          disabled={sending || goingIn}
          className={`w-full flex items-center justify-center gap-2 rounded-xl py-4 min-h-[52px] text-lg font-bold text-white shadow-md disabled:opacity-70 ${called ? 'bg-[#0F766E] hover:bg-[#0B5F59]' : 'bg-[#0B2D4A] hover:bg-[#0F3A5F]'}`}
        >
          {called ? <DoorOpen className="w-6 h-6" /> : <MapPin className="w-5 h-5" />}
          {sending ? 'Avisando...' : called ? (goingIn ? 'Listo, vas entrando' : 'Voy entrando') : 'Ya llegué al consultorio'}
        </button>
      )}

      {/* Planta de la sala */}
      {!inConsultation && (
        <div className="rounded-3xl p-3 sm:p-4" style={{ backgroundColor: DEEP }}>
          <SalaPlanta
            totalSillas={totalSillas}
            miSilla={pos > 0 ? pos : undefined}
            ocupadas={ocupadas}
            estadoMedico={estadoMedico}
            llamado={called}
            nombreMedico={planName}
            className="mx-auto max-w-md"
          />
          <Legend />
        </div>
      )}

      {/* Un solo aviso en ámbar */}
      {!called && !inConsultation && presence !== 'attending' && (
        <div className="flex items-start gap-3 rounded-2xl border-2 border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
          <Clock className="w-5 h-5 mt-0.5 shrink-0 text-amber-700" />
          <p className="text-sm sm:text-base">
            <strong>{presence === 'paused' ? 'El médico hizo una pausa.' : opensAt ? `${doctorName || 'El médico'} abre su sala a las ${opensAt}.` : 'El médico aún no abre su sala.'}</strong> Nadie pierde su lugar.
          </p>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {inConsultation ? 'Estás en consulta con el médico.' : called ? 'Es tu turno, el médico te espera.' : `Turno ${pos}. ${subline}.`}
      </p>

      <Link
        to={appointmentLink}
        className="flex items-center justify-center gap-2 w-full rounded-xl border-2 border-slate-300 bg-white py-3 font-bold hover:bg-slate-50"
        style={{ color: NAVY }}
      >
        <CalendarDays className="w-5 h-5" /> Ver mi cita
      </Link>
    </section>
  );
}
