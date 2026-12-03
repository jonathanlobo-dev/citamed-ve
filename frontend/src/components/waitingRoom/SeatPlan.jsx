/**
 * SeatPlan - CitaMed
 * Sala de espera del paciente con las sillitas diseñadas por Nacho (public/sillitas).
 * Arriba "Tu turno" con el mini semáforo; debajo el plano de 20 sillas (2 + pasillo + 3).
 * No es la forma real del consultorio: representa tu lugar en la fila.
 */
import { buildSeats, shortName } from './seatLayout';

const NAVY = '#0D304B';
const IMG = { free: 'libre', occupied: 'ocupada', mine: 'propia', called: 'llamada' };

function Seat({ seat, called, name }) {
  const state = seat.state === 'mine' && called ? 'called' : seat.state;
  const mine = seat.state === 'mine';
  return (
    <div className="flex flex-col items-center min-w-0">
      <div className="relative w-full max-w-[88px]">
        <img src={`/sillitas/${IMG[state]}.svg`} alt="" className="block w-full h-auto" draggable="false" />
        <b
          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 text-[13px] sm:text-[16px] font-bold"
          style={{ top: '54.7%', color: state === 'free' ? '#133848' : '#fff' }}
        >
          {seat.label}
        </b>
      </div>
      <span className={`h-4 mt-0.5 text-[10px] sm:text-[11px] font-semibold leading-4 truncate max-w-full ${mine ? '' : 'invisible'}`} style={{ color: '#00776f' }}>
        {mine ? `${name ? `${name} · ` : ''}Tú` : '.'}
      </span>
    </div>
  );
}

export default function SeatPlan({ position, total, called, arrived, patientName }) {
  const { seats, hiddenAhead } = buildSeats({ position, total });
  const name = shortName(patientName);
  const ahead = Math.max(0, (Number(position) || 0) - 1);
  const rows = [];
  for (let i = 0; i < seats.length; i += 5) rows.push(seats.slice(i, i + 5));
  const statusText = called ? 'Es tu turno' : 'En espera';
  const aheadText = ahead === 1 ? '1 persona delante' : `${ahead} personas delante`;

  return (
    <section className="grid gap-3 md:grid-cols-[minmax(180px,1fr)_minmax(0,2.4fr)] mb-6" aria-label="Tu lugar en la sala de espera">
      <div className="rounded-2xl p-4 md:p-6 text-white flex md:block items-center flex-wrap gap-x-4 gap-y-1" style={{ backgroundColor: NAVY }}>
        <p className="text-sm text-slate-300 md:mb-1">
          Tu turno
          <strong className="block text-3xl md:text-5xl font-extrabold text-white leading-tight">{position > 0 ? String(position).padStart(2, '0') : '--'}</strong>
        </p>
        <p className="flex items-center gap-2 text-sm md:my-3">
          <img src={`/sillitas/${called ? 'llamado' : 'en-espera'}.svg`} alt="" width="56" height="22" />
          <span className={called ? 'font-bold text-emerald-300' : ''}>{statusText}</span>
        </p>
        {!called && <p className="text-sm">{aheadText}</p>}
        {arrived && <p className="basis-full text-sm text-slate-200 md:mt-4 md:pt-4 md:border-t md:border-white/20">✓ Llegada confirmada</p>}
        <p className="sr-only" aria-live="polite">
          {called ? 'Es tu turno, el médico te espera.' : `Silla ${String(position).padStart(2, '0')}, ${name || 'tu silla'}, en espera. ${aheadText}.`}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-[#F7F5EE] p-2 sm:p-4" aria-hidden="true">
        <p className="mx-auto mb-2 w-fit rounded-md border border-slate-300 bg-white px-3 py-0.5 text-[11px] font-semibold text-slate-600">Consultorio</p>
        {hiddenAhead > 0 && <p className="text-center text-[11px] text-slate-500 mb-1">+{hiddenAhead} más adelante</p>}
        <div className="space-y-1">
          {rows.map((row) => (
            <div key={row[0].number} className="grid grid-cols-[1fr_1fr_10px_1fr_1fr_1fr] sm:grid-cols-[1fr_1fr_24px_1fr_1fr_1fr] gap-1 sm:gap-2">
              <Seat seat={row[0]} called={called} name={name} />
              <Seat seat={row[1]} called={called} name={name} />
              <span />
              {row.slice(2).map((s) => <Seat key={s.number} seat={s} called={called} name={name} />)}
            </div>
          ))}
        </div>
        <p className="mx-auto mt-2 w-fit text-[11px] font-semibold text-slate-500">Entrada</p>
      </div>
    </section>
  );
}
