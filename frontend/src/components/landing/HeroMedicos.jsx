/**
 * HeroMedicos - CitaMed
 * Bloque principal de la portada, igual a la propuesta REV1 de Nacho (15/12/2026, pantalla 01):
 * fondo azul de marca, «Para médicos en Venezuela», botón principal para el médico,
 * «Buscar médico» en segundo plano y tres datos de confianza (MPPS, QR, BCV).
 * Lo usan las dos portadas (LandingPage y LandingPageV2).
 */
import { Search } from 'lucide-react';

const TRUST = [['MPPS', 'verificado'], ['QR', 'en cada récipe'], ['BCV', 'tasa del día']];

export default function HeroMedicos({ doctorRegisterHref, directoryHref }) {
  return (
    <section id="inicio" className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white scroll-mt-16">
      <div className="max-w-xl mx-auto px-5 pt-12 pb-14 md:pt-20 md:pb-24">
        <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#00BFA6]">Para médicos en Venezuela</p>
        <h1 className="mt-3 text-4xl sm:text-5xl font-extrabold leading-[1.1]">
          Tu consultorio en orden. <span className="text-[#00BFA6]">Tus pacientes, más cerca.</span>
        </h1>
        <p className="mt-5 text-base sm:text-lg text-white/85 leading-relaxed">
          Agenda, sala de espera en vivo, récipes con QR y cobros a tasa BCV. Todo desde tu teléfono.
        </p>
        <div className="mt-7 space-y-3">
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
    </section>
  );
}
