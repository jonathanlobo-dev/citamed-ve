/**
 * LandingPageV2 - CitaMed
 * Portada nueva (propuesta B, oscura) con planes y precios que salen de la API.
 * Se muestra solo con FEATURES.landingV2. Solo cuenta lo que ya existe en la plataforma.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, Armchair, Stethoscope, Sparkles, FileCheck2, Wallet, Globe, BellRing,
  Search, QrCode, HeartPulse, Check, ChevronDown, ArrowRight, Menu, X, Mail,
  X as XIcon, CircleCheck
} from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import { appHref } from '../config/appUrl';
import { useAuth } from '../context/AuthContext';
import { getPublicPlans } from '../services/plansService';

const SUPPORT_EMAIL = 'soporte@citamedve.app';

const BEFORE = [
  'Agenda en cuaderno y WhatsApp',
  'Pacientes esperando sin saber su turno',
  'Récipes a mano que nadie puede verificar',
  'Cuentas en bolívares hechas en calculadora'
];
const AFTER = [
  'Citas en línea que se confirman solas',
  'Sala de espera en vivo en el teléfono',
  'Récipes PDF con código QR',
  'Cobros a tasa BCV con recibo'
];

const FEATURES = [
  { icon: CalendarDays, title: 'Agenda en orden', text: 'Día, semana y mes, con varios consultorios y tus horarios.' },
  { icon: Armchair, title: 'Sala de espera en vivo', text: 'Ves quién llegó y el paciente sigue su turno en el teléfono.' },
  { icon: Stethoscope, title: 'Espacio Clínico', text: 'Nota SOAP, signos vitales, examen físico y alertas de alergia.' },
  { icon: Sparkles, title: 'Dicta y la IA redacta', text: 'Dictas por voz y la IA ordena la nota o el récipe; tú revisas.' },
  { icon: FileCheck2, title: 'Documentos con QR', text: 'Récipes, órdenes, reposos e informes que cualquiera verifica.' },
  { icon: Wallet, title: 'Cobros a tasa BCV', text: 'Dólares o bolívares con la tasa del día y recibo verificable.' },
  { icon: Globe, title: 'Tu página propia', text: 'Un enlace con tu perfil y botón para agendar.' },
  { icon: BellRing, title: 'Avisos al instante', text: 'Campanita y notificaciones en el teléfono para ti y tu paciente.' }
];

const PATIENT_POINTS = [
  { icon: Search, title: 'Busca a tu médico', text: 'Por especialidad y ciudad, con su perfil a la vista.' },
  { icon: CalendarDays, title: 'Agenda en línea', text: 'Eliges día y hora disponibles, sin llamadas.' },
  { icon: Armchair, title: 'Tu turno en el teléfono', text: 'Sigues la sala de espera y llegas cuando te toca.' },
  { icon: HeartPulse, title: 'Tu historia contigo', text: 'Consultas y documentos de tus médicos en un solo lugar.' },
  { icon: QrCode, title: 'Récipes verificables', text: 'Cada récipe trae un QR que la farmacia puede comprobar.' }
];

const FAQ = [
  { q: '¿Necesito instalar algo?', a: 'No. Funciona en el navegador y se puede instalar como app en el teléfono.' },
  { q: '¿Cómo funciona el pago anual?', a: 'Pagas menos meses de los 12 y usas el año completo. En cada plan ves cuántos meses pagas y cuánto ahorras.' },
  { q: '¿Puedo cambiar de plan?', a: 'Sí, escríbenos y lo ajustamos.' },
  { q: '¿Cómo verifican a los médicos?', a: 'Consultamos tu MPPS en el SACS al registrarte y el equipo de CitaMed lo aprueba.' },
  { q: '¿Puedo cobrar en bolívares?', a: 'Sí, con la tasa BCV del día.' },
  { q: '¿Quién ve la historia del paciente?', a: 'El paciente ve todo; cada médico solo sus propias consultas.' },
  { q: '¿Cuánto cuesta para el paciente?', a: 'Nada. Buscar médico, agendar y llevar tu historia es siempre gratis.' }
];

function formatUsd(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

function SectionTitle({ title, text, light }) {
  return (
    <div className="max-w-2xl mx-auto text-center mb-10">
      <h2 className={`text-3xl md:text-4xl font-extrabold ${light ? 'text-white' : 'text-[#0D304B]'}`}>{title}</h2>
      {text && <p className={`mt-3 text-lg ${light ? 'text-[#b8cdda]' : 'text-slate-600'}`}>{text}</p>}
    </div>
  );
}

function PlanCard({ plan, annual, href }) {
  const monthly = Number(plan.priceMonthlyUsd);
  const annualTotal = Number(plan.annualTotalUsd);
  const savings = Number(plan.annualSavingsUsd);
  const hasAnnual = Number.isFinite(annualTotal) && annualTotal > 0 && plan.annualMonths;
  const showAnnual = annual && hasAnnual;
  const features = Array.isArray(plan.features) ? plan.features : [];

  return (
    <div className={`relative bg-white rounded-3xl p-7 text-left flex flex-col ${plan.isPopular ? 'border-2 border-[#00B9A5] shadow-xl shadow-[#00B9A5]/15' : 'border border-slate-200'}`}>
      {plan.isPopular && (
        <span className="absolute -top-3.5 right-6 bg-[#FF8A00] text-white text-xs font-bold px-3 py-1.5 rounded-full">Más elegido</span>
      )}
      <h3 className="text-2xl font-bold text-[#0D304B]">{plan.name}</h3>
      {plan.description && <p className="text-sm text-slate-500 mt-1">{plan.description}</p>}
      <div className="mt-4">
        <span className="text-5xl font-extrabold text-[#0D304B]">{formatUsd(showAnnual ? annualTotal : monthly)}</span>
        <span className="text-slate-500">{showAnnual ? '/año' : '/mes'}</span>
      </div>
      <p className="text-sm text-teal-700 min-h-[1.25rem] mt-1">
        {showAnnual
          ? `Pagas ${plan.annualMonths} meses, usas 12.${savings > 0 ? ` Ahorras ${formatUsd(savings)}` : ''}`
          : hasAnnual ? `o ${formatUsd(annualTotal)} al año (pagas ${plan.annualMonths} meses)` : ''}
      </p>
      <ul className="mt-5 mb-7 space-y-2.5 text-slate-700 flex-1">
        {features.map((f) => (
          <li key={f} className="flex gap-2.5 text-sm leading-snug">
            <Check className="w-4 h-4 mt-0.5 text-[#00B9A5] flex-shrink-0" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <a
        href={href}
        className={`block text-center font-bold px-5 py-3 rounded-xl transition ${plan.isPopular ? 'bg-[#00B9A5] text-white hover:opacity-90' : 'border-2 border-[#00B9A5] text-[#00B9A5] hover:bg-[#00B9A5]/5'}`}
      >
        Empieza con {plan.name}
      </a>
    </div>
  );
}

function LandingPageV2() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(-1);
  const [annual, setAnnual] = useState(false);
  const [plans, setPlans] = useState(null); // null = cargando
  const [plansError, setPlansError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getPublicPlans()
      .then((list) => { if (!cancelled) setPlans(Array.isArray(list) ? list : []); })
      .catch(() => { if (!cancelled) { setPlans([]); setPlansError(true); } });
    return () => { cancelled = true; };
  }, []);

  const loginHref = appHref('/login');
  const doctorRegisterHref = appHref('/registro?role=doctor');
  const directoryHref = appHref('/directorio');

  const { user, getDashboardPath } = useAuth();
  const panelHref = user ? appHref(getDashboardPath(user.role)) : null;

  const hasPlans = Array.isArray(plans) && plans.length > 0;
  const cheapest = useMemo(() => {
    if (!hasPlans) return null;
    const prices = plans.map((p) => Number(p.priceMonthlyUsd)).filter((n) => Number.isFinite(n) && n > 0);
    return prices.length ? Math.min(...prices) : null;
  }, [plans, hasPlans]);
  const anyAnnual = hasPlans && plans.some((p) => Number(p.annualTotalUsd) > 0 && p.annualMonths);

  const nav = [
    { href: '#medicos', label: 'Médicos' },
    { href: '#pacientes', label: 'Pacientes' },
    { href: '#planes', label: 'Planes' },
    { href: '#preguntas', label: 'Preguntas' }
  ];

  const enterHref = panelHref || loginHref;
  const enterLabel = panelHref ? 'Ir a mi panel' : 'Entrar';

  return (
    <div className="min-h-screen bg-white text-[#0D304B] overflow-x-hidden">
      {/* Barra superior */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <a href="#inicio" aria-label="CitaMed, inicio"><BrandLogo textClassName="text-2xl" /></a>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {nav.map((n) => <a key={n.href} href={n.href} className="hover:text-[#00B9A5]">{n.label}</a>)}
            <a href={enterHref} className="px-4 py-2 rounded-xl bg-[#00B9A5] text-white font-semibold hover:opacity-90">{enterLabel}</a>
          </nav>
          <button type="button" className="md:hidden p-2" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={menuOpen}>
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
        {menuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            {nav.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)} className="block font-medium text-slate-700">{n.label}</a>
            ))}
            <a href={enterHref} className="block text-center font-semibold px-4 py-2.5 rounded-xl bg-[#00B9A5] text-white">{enterLabel}</a>
          </div>
        )}
      </header>

      <main id="contenido">
        {/* Portada oscura */}
        <section id="inicio" className="bg-[#0D304B] text-white scroll-mt-16">
          <div className="max-w-5xl mx-auto px-4 py-16 md:py-24 text-center">
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold leading-[1.1] max-w-3xl mx-auto">
              Menos papeles. <span className="text-[#00B9A5]">Más tiempo</span> para tus pacientes.
            </h1>
            <p className="mt-6 text-lg md:text-xl text-[#b8cdda] max-w-2xl mx-auto leading-relaxed">
              CitaMed ordena tu agenda, tu sala de espera y tus documentos, y te deja dictar la consulta mientras la IA la redacta.
            </p>
            <div className="mt-8">
              {cheapest ? (
                <a href="#planes" className="inline-flex items-center justify-center gap-2 font-bold px-6 py-3.5 rounded-xl bg-[#FF8A00] text-white hover:opacity-90">
                  Empieza hoy desde {formatUsd(cheapest)}/mes <ArrowRight className="w-4 h-4" />
                </a>
              ) : (
                <a href={doctorRegisterHref} className="inline-flex items-center justify-center gap-2 font-bold px-6 py-3.5 rounded-xl bg-[#FF8A00] text-white hover:opacity-90">
                  Crear mi cuenta de médico <ArrowRight className="w-4 h-4" />
                </a>
              )}
            </div>
            <dl className="mt-12 grid grid-cols-3 gap-3 sm:gap-12 max-w-xl mx-auto text-[#b8cdda]">
              {[['MPPS', 'verificado en el SACS'], ['QR', 'en cada récipe'], ['BCV', 'tasa del día']].map(([big, small]) => (
                <div key={big}>
                  <dt className="text-2xl sm:text-3xl font-extrabold text-white">{big}</dt>
                  <dd className="text-xs sm:text-sm mt-1">{small}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Antes / Con CitaMed */}
        <section id="medicos" className="max-w-5xl mx-auto px-4 py-16 md:py-20 scroll-mt-16">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-3xl bg-[#fff3e6] p-7">
              <h3 className="text-xl font-bold mb-3">Antes</h3>
              <ul className="space-y-3">
                {BEFORE.map((t) => (
                  <li key={t} className="flex gap-3"><XIcon className="w-5 h-5 mt-0.5 text-[#FF8A00] flex-shrink-0" /><span>{t}</span></li>
                ))}
              </ul>
            </div>
            <div className="rounded-3xl bg-[#e6f8f5] p-7">
              <h3 className="text-xl font-bold mb-3">Con CitaMed</h3>
              <ul className="space-y-3">
                {AFTER.map((t) => (
                  <li key={t} className="flex gap-3"><CircleCheck className="w-5 h-5 mt-0.5 text-[#00B9A5] flex-shrink-0" /><span>{t}</span></li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Lo que incluye */}
        <section className="max-w-6xl mx-auto px-4 pb-16 md:pb-20">
          <SectionTitle title="Lo que incluye" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-[#00B9A5] hover:shadow-md transition">
                <span className="inline-flex p-2.5 rounded-xl bg-[#00B9A5]/10 text-[#00B9A5] mb-3"><Icon className="w-5 h-5" /></span>
                <h4 className="font-bold">{title}</h4>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pacientes */}
        <section id="pacientes" className="bg-[#F2F6F8] scroll-mt-16">
          <div className="max-w-6xl mx-auto px-4 py-16 md:py-20">
            <SectionTitle
              title="Para pacientes: siempre gratis"
              text="Encuentra a tu médico, agenda en minutos y ten tu información siempre a mano."
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {PATIENT_POINTS.map(({ icon: Icon, title, text }) => (
                <div key={title} className="bg-white rounded-2xl p-5 border border-slate-200">
                  <span className="inline-flex p-2.5 rounded-xl bg-[#FF8A00]/10 text-[#FF8A00] mb-3"><Icon className="w-5 h-5" /></span>
                  <h4 className="font-bold">{title}</h4>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">{text}</p>
                </div>
              ))}
            </div>
            <div className="text-center mt-10">
              <a href={directoryHref} className="inline-flex items-center justify-center gap-2 font-bold px-6 py-3.5 rounded-xl bg-[#00B9A5] text-white hover:opacity-90">
                <Search className="w-4 h-4" /> Buscar médico
              </a>
            </div>
          </div>
        </section>

        {/* Planes */}
        <section id="planes" className="bg-[#F2F6F8] border-t border-slate-200 scroll-mt-16">
          <div className="max-w-5xl mx-auto px-4 py-16 md:py-20 text-center">
            <SectionTitle
              title="Planes simples, sin sorpresas"
              text={hasPlans ? 'Precios en dólares.' : undefined}
            />

            {plans === null && (
              <div className="flex justify-center py-10" role="status" aria-label="Cargando planes">
                <div className="w-8 h-8 border-4 border-[#00B9A5] border-t-transparent rounded-full animate-spin" />
              </div>
            )}

            {hasPlans && (
              <>
                {anyAnnual && (
                  <div className="inline-flex bg-[#e6eef2] rounded-full p-1 mb-10" role="group" aria-label="Periodo de pago">
                    <button
                      type="button"
                      onClick={() => setAnnual(false)}
                      aria-pressed={!annual}
                      className={`px-5 py-2.5 rounded-full font-semibold text-sm ${!annual ? 'bg-white shadow' : ''}`}
                    >Mensual</button>
                    <button
                      type="button"
                      onClick={() => setAnnual(true)}
                      aria-pressed={annual}
                      className={`px-5 py-2.5 rounded-full font-semibold text-sm ${annual ? 'bg-white shadow' : ''}`}
                    >Anual</button>
                  </div>
                )}
                <div className={`grid gap-6 mx-auto ${plans.length === 1 ? 'max-w-sm' : plans.length === 2 ? 'md:grid-cols-2 max-w-3xl' : 'md:grid-cols-3'}`}>
                  {plans.map((p) => <PlanCard key={p.id} plan={p} annual={annual} href={doctorRegisterHref} />)}
                </div>
              </>
            )}

            {plans !== null && !hasPlans && (
              <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-7">
                <p className="text-slate-700 leading-relaxed">
                  {plansError
                    ? 'No pudimos cargar los planes en este momento. Intenta de nuevo en unos minutos o escríbenos y te los enviamos.'
                    : 'Escríbenos y te contamos los planes disponibles.'}
                </p>
                <div className="mt-5 flex flex-col sm:flex-row gap-3 justify-center">
                  <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex items-center justify-center gap-2 font-bold px-5 py-3 rounded-xl bg-[#00B9A5] text-white hover:opacity-90">
                    <Mail className="w-4 h-4" /> Escribir a soporte
                  </a>
                  <a href={doctorRegisterHref} className="inline-flex items-center justify-center gap-2 font-semibold px-5 py-3 rounded-xl border border-slate-300 hover:border-[#00B9A5]">
                    Crear mi cuenta de médico
                  </a>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Preguntas */}
        <section id="preguntas" className="max-w-3xl mx-auto px-4 py-16 md:py-20 scroll-mt-16">
          <SectionTitle title="Preguntas frecuentes" />
          <div>
            {FAQ.map((f, i) => (
              <div key={f.q} className="border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === i ? -1 : i)}
                  className="w-full flex items-center justify-between gap-4 text-left py-4 font-semibold"
                  aria-expanded={openFaq === i}
                >
                  {f.q}
                  <ChevronDown className={`w-5 h-5 flex-shrink-0 text-slate-400 transition-transform ${openFaq === i ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === i && <p className="pb-4 text-slate-600 leading-relaxed">{f.a}</p>}
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="bg-[#0D304B] text-[#cfe0ea]">
        <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col md:flex-row gap-5 md:items-center md:justify-between text-sm">
          <p><span className="font-extrabold text-white">CitaMed</span> · Plataforma de salud de Venezuela</p>
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="/terminos" className="hover:text-white">Términos</a>
            <a href="/privacidad" className="hover:text-white">Privacidad</a>
            <a href="/codigo-etica" className="hover:text-white">Código de ética</a>
          </nav>
        </div>
        <p className="text-center text-xs pb-6">© {new Date().getFullYear()} CitaMed. Todos los derechos reservados.</p>
      </footer>
    </div>
  );
}

export default LandingPageV2;
