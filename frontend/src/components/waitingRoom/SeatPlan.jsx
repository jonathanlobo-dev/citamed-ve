/**
 * SeatPlan - CitaMed
 * Sala de espera del paciente con las sillitas diseñadas por Nacho (public/sillitas), según su
 * maqueta del 03/12: franja de llegada, "Tu turno" (bloque en computadora, barra en el teléfono)
 * y el plano como un cuarto con paredes, puertas, leyenda y una matica.
 * No es la forma real del consultorio: representa tu lugar en la fila.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Bell, Clock, Hourglass, Armchair, CalendarDays, MapPin } from 'lucide-react';
import { buildSeats, shortName, SEATS } from './seatLayout';

const NAVY = '#0D304B';
const TEAL = '#00776f';
const IMG = { free: 'libre', occupied: 'ocupada', mine: 'propia', called: 'llamada' };

function Seat({ seat, called, name }) {
  const state = seat.state === 'mine' && called ? 'called' : seat.state;
  const mine = seat.state === 'mine';
  return (
    <div className="flex flex-col items-center min-w-0">
      <div className="relative w-full max-w-[88px]" style={{ filter: 'drop-shadow(0 3px 3px rgba(13,48,75,.18))' }}>
        <img src={`/sillitas/${IMG[state]}.svg`} alt="" className="block w-full h-auto" draggable="false" />
        <b
          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 text-[12px] sm:text-[16px] font-bold"
          style={{ top: '54.7%', color: state === 'free' ? '#133848' : '#fff' }}
        >
          {seat.label}
        </b>
      </div>
      <span
        className={`h-4 mt-0.5 px-1.5 rounded-md text-[9px] sm:text-[11px] font-bold leading-4 truncate max-w-full text-white ${mine ? '' : 'invisible'}`}
        style={{ backgroundColor: called ? '#16a34a' : TEAL }}
      >
        {mine ? `${name ? `${name} · ` : ''}Tú` : '.'}
      </span>
    </div>
  );
}

/** Puerta: un tramo abierto en la pared con el arco de apertura */
function Door({ className, flip }) {
  return (
    <svg viewBox="0 0 40 40" className={`absolute w-7 h-7 sm:w-10 sm:h-10 text-slate-400 ${className}`} aria-hidden="true">
      <g transform={flip ? 'translate(0 40) scale(1 -1)' : undefined}>
        <path d="M2 2 L2 38" stroke="currentColor" strokeWidth="2.5" />
        <path d="M2 38 A36 36 0 0 0 38 2" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 2" />
      </g>
    </svg>
  );
}

function Plant({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={`absolute w-8 h-8 sm:w-11 sm:h-11 ${className}`} aria-hidden="true">
      <circle cx="24" cy="24" r="12" fill="#8a5a3b" />
      <circle cx="24" cy="24" r="9.5" fill="#5b3a26" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <ellipse key={a} cx="24" cy="12" rx="5" ry="11" fill={a % 90 ? '#3f8f3a' : '#2f7a2c'} transform={`rotate(${a} 24 24)`} />
      ))}
      <circle cx="24" cy="24" r="4" fill="#4fa046" />
    </svg>
  );
}

function Legend() {
  const item = (color, border, text) => (
    <span className="inline-flex items-center gap-1.5">
      <span className="w-4 h-3 rounded-[4px]" style={{ backgroundColor: color, border: `1.5px solid ${border}` }} />
      {text}
    </span>
  );
  return (
    <div className="flex justify-center gap-5 mt-3 text-[11px] sm:text-xs text-slate-600">
      {item('#1d4f5a', '#1d4f5a', 'Ocupada')}
      {item('#14a394', TEAL, 'Tu silla')}
      {item('#e5eaec', '#c3ccd0', 'Libre')}
    </div>
  );
}

export default function SeatPlan({ position, total, called: calledProp, inConsultation, arrived, patientName, estimatedTime, avgMinutes, onArrive, appointmentLink = '/paciente/mis-citas' }) {
  const [sending, setSending] = useState(false);
  const called = calledProp || inConsultation;
  const arrive = async () => {
    if (!onArrive || sending) return;
    setSending(true);
    try { await onArrive(); } finally { setSending(false); }
  };
  const { seats, hiddenAhead } = buildSeats({ position, total });
  const name = shortName(patientName);
  const ahead = Math.max(0, (Number(position) || 0) - 1);
  const rows = [];
  for (let i = 0; i < seats.length; i += 5) rows.push(seats.slice(i, i + 5));
  const turn = position > 0 ? String(position).padStart(2, '0') : '--';
  const signal = <img src={`/sillitas/${called ? 'llamado' : 'en-espera'}.svg`} alt="" width="56" height="22" />;
  const statusText = inConsultation ? 'En consulta' : called ? 'Es tu turno' : 'En espera';
  const aheadText = inConsultation ? 'Estás en consulta' : called ? 'Pasa al consultorio' : ahead === 1 ? '1 persona delante' : `${ahead} personas delante`;

  return (
    <section className="mb-6 space-y-3" aria-label="Tu lugar en la sala de espera">
      {/* Franja de llegada */}
      <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm">
        {arrived && (
          <>
            <span className="flex items-center gap-2 font-bold text-slate-800 shrink-0"><CheckCircle2 className="w-5 h-5 text-emerald-600" /> Llegada confirmada</span>
            <span className="h-6 w-px bg-emerald-300 shrink-0" />
          </>
        )}
        <span className="flex items-center gap-2 text-slate-700"><Bell className="w-4 h-4 shrink-0" /> {inConsultation ? 'Estás en consulta con el médico.' : called ? (arrived ? 'El médico ya sabe que vas.' : 'El médico te está llamando.') : 'Te avisaremos aquí cuando sea tu turno.'}</span>
      </div>

      {/* Avisar al médico desde el teléfono (QA Nacho 05/12) */}
      {onArrive && !arrived && !inConsultation && (
        <button
          type="button"
          onClick={arrive}
          disabled={sending}
          className={`w-full flex items-center justify-center gap-2 rounded-xl py-3.5 min-h-[44px] text-base font-bold text-white shadow-md disabled:opacity-60 ${called ? 'bg-emerald-600 hover:bg-emerald-700 animate-pulse' : 'bg-[#0F766E] hover:bg-[#0B5F59]'}`}
        >
          <MapPin className="w-5 h-5" />
          {sending ? 'Avisando...' : called ? 'Ya voy' : 'Ya estoy en el consultorio'}
        </button>
      )}

      {/* Turno en el teléfono: barra compacta */}
      <div className={`md:hidden grid ${estimatedTime ? 'grid-cols-4' : 'grid-cols-3'} items-center rounded-xl px-3 py-2.5 text-white text-center divide-x divide-white/20`} style={{ backgroundColor: NAVY }}>
        <div className="text-left"><span className="block text-[11px] text-slate-300">Turno</span><strong className="text-3xl font-extrabold leading-none">{turn}</strong></div>
        <div className="flex flex-col items-center gap-0.5">{signal}<span className={`text-[11px] ${called ? 'font-bold text-emerald-300' : ''}`}>{statusText}</span></div>
        <div className="text-[11px] leading-tight px-1">{aheadText}</div>
        {estimatedTime && <div className="text-[11px] leading-tight px-1">Entrada estimada<strong className="block text-sm">{estimatedTime}</strong></div>}
      </div>

      <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_minmax(0,2.4fr)]">
        {/* Turno en computadora: bloque */}
        <div className="hidden md:flex flex-col rounded-2xl p-6 text-white" style={{ backgroundColor: NAVY }}>
          <span className="text-lg font-semibold">Tu turno</span>
          <div className="flex items-center gap-4 mt-1">
            <strong className="text-6xl font-extrabold leading-none">{turn}</strong>
            <span className="h-14 w-px bg-white/25" />
            <span className="flex flex-col items-center gap-1 text-sm">{signal}<span className={called ? 'font-bold text-emerald-300' : ''}>{statusText}</span></span>
          </div>
          <p className="mt-5 text-lg font-bold">{aheadText}</p>
          {(estimatedTime || avgMinutes) && (
          <div className="mt-5 pt-5 border-t border-white/25 space-y-4">
            {estimatedTime && <p className="flex items-center gap-3"><Clock className="w-6 h-6 shrink-0" /><span className="text-sm leading-tight">Entrada estimada<strong className="block text-xl">{estimatedTime}</strong></span></p>}
            {avgMinutes && <p className="flex items-center gap-3"><Hourglass className="w-6 h-6 shrink-0" /><span className="text-sm leading-tight">Duración promedio<strong className="block text-xl">{avgMinutes} min</strong></span></p>}
          </div>
          )}
        </div>

        {/* Plano de la sala */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4" aria-hidden="true">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-base sm:text-lg font-bold" style={{ color: NAVY }}>Sala virtual</h3>
            <span className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-600"><Armchair className="w-4 h-4" /> {SEATS} sillas</span>
          </div>
          <div
            className="relative rounded-md border-[5px] sm:border-[7px] border-[#9aa6ad] px-2 sm:px-6 pt-8 sm:pt-10 pb-9 sm:pb-12"
            style={{ background: 'linear-gradient(180deg,#f3eee3 0%,#ece5d6 100%)', boxShadow: 'inset 0 0 0 2px #c9d1d5, inset 0 6px 14px rgba(0,0,0,.06)' }}
          >
            <span className="absolute -top-[5px] sm:-top-[7px] left-1/2 -translate-x-1/2 rounded-md border border-slate-300 bg-white px-3 py-0.5 text-[10px] sm:text-xs font-semibold text-slate-700 shadow-sm">Consultorio</span>
            <Door className="top-0 right-2 sm:right-4" />
            {hiddenAhead > 0 && <p className="absolute top-6 sm:top-8 inset-x-0 text-center text-[10px] text-slate-500">+{hiddenAhead} más adelante</p>}
            <div className="space-y-1 sm:space-y-2">
              {rows.map((row) => (
                <div key={row[0].number} className="grid grid-cols-[1fr_1fr_8px_1fr_1fr_1fr] sm:grid-cols-[1fr_1fr_28px_1fr_1fr_1fr] gap-1 sm:gap-2">
                  <Seat seat={row[0]} called={called} name={name} />
                  <Seat seat={row[1]} called={called} name={name} />
                  <span />
                  {row.slice(2).map((s) => <Seat key={s.number} seat={s} called={called} name={name} />)}
                </div>
              ))}
            </div>
            <span className="absolute -bottom-[5px] sm:-bottom-[7px] left-1/3 -translate-x-1/2 bg-[#ece5d6] px-4 sm:px-6 pt-0.5 text-[10px] sm:text-xs font-semibold text-slate-700 border-x-2 border-slate-400">Entrada</span>
            <Door className="bottom-0 left-[calc(33%+28px)] sm:left-[calc(33%+40px)]" flip />
            <Plant className="bottom-1 right-1 sm:bottom-2 sm:right-2" />
          </div>
          <Legend />
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {inConsultation ? 'Estás en consulta con el médico.' : called ? 'Es tu turno, el médico te espera.' : `Silla ${turn}, ${name || 'tu silla'}, en espera. ${aheadText}.`}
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
