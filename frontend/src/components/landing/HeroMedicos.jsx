/**
 * HeroMedicos - CitaMed
 * Bloque principal de la portada, igual a la propuesta REV1 de Nacho (15/12/2026, pantalla 01):
 * fondo azul de marca, «Para médicos en Venezuela», botón principal para el médico,
 * «Buscar médico» en segundo plano y tres datos de confianza (MPPS, QR, BCV).
 * En computadora va en dos columnas, con una vista de la agenda a la derecha (22/12).
 * Lo usan las dos portadas (LandingPage y LandingPageV2).
 */
import { Mic, QrCode, Search } from 'lucide-react';

const TRUST = [['MPPS', 'verificado'], ['QR', 'en cada récipe'], ['BCV', 'tasa del día']];

/** Vista de ejemplo del producto; solo en pantallas anchas. */
function HeroMockup() {
  const rows = [
    { time: '08:30', name: 'María G.', state: 'Atendida', cls: 'bg-slate-100 text-slate-500' },
    { time: '09:00', name: 'Luis P.', state: 'En consulta', cls: 'bg-teal-100 text-teal-700' },
    { time: '09:30', name: 'Ana R.', state: 'En sala', cls: 'bg-amber-100 text-amber-700' },
    { time: '10:00', name: 'José M.', state: 'Confirmada', cls: 'bg-slate-100 text-slate-700' }
  ];
  return (
    <div className="relative hidden lg:block w-full max-w-md mx-auto" aria-hidden="true">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs text-slate-500">Hoy</p>
            <p className="font-bold text-slate-900">Tu agenda</p>
          </div>
        </div>
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.time} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50">
              <span className="text-sm font-mono text-slate-500 w-12">{r.time}</span>
              <span className="flex-1 font-medium text-slate-800">{r.name}</span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${r.cls}`}>{r.state}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -bottom-11 left-0 xl:-left-10 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 flex items-center gap-3">
        <span className="p-2 rounded-xl bg-teal-600 text-white"><Mic className="w-4 h-4" /></span>
        <div>
          <p className="text-xs text-slate-500">Dictado</p>
          <p className="text-sm font-semibold text-slate-800">Nota SOAP lista</p>
        </div>
      </div>
      <div className="absolute -top-9 right-0 xl:-right-6 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 flex items-center gap-3">
        <span className="p-2 rounded-xl bg-orange-500 text-white"><QrCode className="w-4 h-4" /></span>
        <div>
          <p className="text-xs text-slate-500">Récipe</p>
          <p className="text-sm font-semibold text-slate-800">Verificable</p>
        </div>
      </div>
    </div>
  );
}

export default function HeroMedicos({ doctorRegisterHref, directoryHref }) {
  return (
    <section id="inicio" className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white scroll-mt-16">
      <div className="mx-auto max-w-xl lg:max-w-6xl px-5 lg:px-4 pt-12 pb-14 md:pt-16 md:pb-20 lg:grid lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-20">
        <div>
        <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#00BFA6]">Para médicos en Venezuela</p>
        <h1 className="mt-3 text-4xl sm:text-5xl xl:text-6xl font-extrabold leading-[1.1]">
          Tu consultorio en orden. <span className="text-[#00BFA6] lg:block">Tus pacientes, más cerca.</span>
        </h1>
        <p className="mt-5 text-base sm:text-lg text-white/85 leading-relaxed">
          Agenda, sala de espera en vivo, récipes con QR y cobros a tasa BCV. Todo desde tu teléfono.
        </p>
        <div className="mt-7 space-y-3 xl:space-y-0 xl:grid xl:grid-cols-2 xl:gap-3">
          <a href={doctorRegisterHref} className="flex items-center justify-center w-full rounded-2xl bg-[#0F766E] hover:bg-[#0B5F59] py-4 text-lg font-bold text-white transition-colors">
            Crear mi cuenta de médico
          </a>
          <a href={directoryHref} className="flex items-center justify-center gap-2 w-full rounded-2xl border border-white/30 hover:bg-white/10 py-4 text-lg font-bold text-white transition-colors">
            <Search className="w-5 h-5" /> Buscar médico
          </a>
        </div>
        <dl className="mt-6 grid grid-cols-3 gap-2">
          {TRUST.map(([big, small]) => (
            <div key={big} className="rounded-xl bg-white/10 px-2 py-3 text-center">
              <dt className="text-lg font-extrabold">{big}</dt>
              <dd className="text-xs text-white/75">{small}</dd>
            </div>
          ))}
        </dl>
        </div>
        <HeroMockup />
      </div>
    </section>
  );
}
