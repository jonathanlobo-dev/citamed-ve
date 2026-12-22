/**
 * DashboardMedico - CitaMed
 * Inicio del médico igual a la propuesta REV1 de Nacho (pantalla 20): franja azul con «Hoy tienes N citas»,
 * la próxima cita, «Abrir sala» y «Ver agenda»; tres datos (llegaron, cobrado hoy, reseñas) y la
 * configuración como un solo paso pendiente.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ShieldCheck, MapPin, Clock, CreditCard, Camera, Link2, Star, Armchair, Wallet, UserRound, IdCard } from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import EmailVerifyCard from '../components/common/EmailVerifyCard';
import useDoctorProfile from '../hooks/useDoctorProfile';
import { FEATURES } from '../config/features';
import DoctorShell from '../components/doctor/DoctorShell';
import SubscriptionCard from '../components/doctor/SubscriptionCard';
import { buildSetupTasks } from '../components/doctor/setupTasks';
import { doctorTitle, genderOf } from '../utils/doctorTitle';
import appointmentService from '../services/appointmentService';
import paymentService from '../services/paymentService';
import api from '../services/api';
import ScreenHero from '../components/common/ScreenHero';
import { plural } from '../utils/plural';
import { formatTime12 } from '../utils/appointmentLabels';

const NAVY = '#0D304B';
const TEAL = '#00B9A5';

// Estado de la verificación, con el perfil recién consultado (no con la sesión guardada)
const VERIFICATION = {
  pending: { pill: 'En revisión', pillCls: 'bg-amber-50 text-amber-700 border-amber-200', text: 'Consultamos tu MPPS en el SACS y estamos revisando tu solicitud. Mientras tanto puedes preparar tu consultorio; para atender, emitir documentos o cobrar hace falta la aprobación.', action: 'Ver estado' },
  rejected: { pill: 'Rechazada', pillCls: 'bg-red-50 text-red-700 border-red-200', text: 'Tu verificación fue rechazada. Revisa el motivo y vuelve a enviar tu solicitud.', action: 'Revisar verificación' },
  documents_incomplete: { pill: 'Faltan documentos', pillCls: 'bg-orange-50 text-orange-700 border-orange-200', text: 'No pudimos confirmar tu MPPS en el SACS. Sube tu título, tu certificado MPPS y tu cédula para revisarlo a mano.', action: 'Subir documentos' },
  unverified: { pill: 'Por revisar', pillCls: 'bg-orange-50 text-orange-700 border-orange-200', text: 'Revisa el estado de tu verificación. Puedes preparar tu consultorio, pero para atender, emitir documentos o cobrar primero debe aprobarse.', action: 'Ver verificación' }
};

// Texto del botón de cada tarea, como en la propuesta
const TASK_UI = {
  cedula: { title: 'Tu cédula', hint: 'La comparamos con el SACS. Es privada: no se publica.', doneHint: 'Tu cédula ya está guardada.', action: 'Agregar', icon: IdCard },
  title: { title: 'Dr. o Dra.', hint: 'Elige cómo quieres que te llamen. Mientras tanto apareces como Dr(a).', doneHint: 'Ya elegiste cómo te llaman.', action: 'Elegir', icon: UserRound },
  location: { title: 'Dirección del consultorio', hint: 'Indica dónde recibirás a tus pacientes.', doneHint: 'Tu dirección ya está cargada.', action: 'Agregar', icon: MapPin },
  schedule: { title: 'Horarios de atención', many: true, hint: 'Los pacientes solo agendan en los horarios que publiques.', doneHint: 'Tu disponibilidad ya está configurada.', action: 'Configurar', icon: Clock },
  price: { title: 'Tarifa de la consulta', hint: 'Define el precio que verá el paciente.', doneHint: 'Tu tarifa ya está definida.', action: 'Definir', icon: CreditCard },
  photo: { title: 'Fotografía de perfil', hint: 'Dale una imagen profesional a tu perfil.', doneHint: 'Tu foto ya está en tu perfil.', action: 'Subir', icon: Camera },
  payments: { title: 'Métodos de cobro', many: true, hint: 'Pago Móvil, transferencia, Zelle o efectivo.', doneHint: 'Tus métodos de cobro ya están listos.', action: 'Configurar', icon: Wallet },
  share: { title: 'Tu página pública', hint: 'Comparte tu enlace por WhatsApp.', action: null, icon: Link2 }
};

function DashboardMedico() {
  const { user, refreshUser } = useAuth();
  const { profile, fetchMyProfile } = useDoctorProfile();

  useEffect(() => {
    fetchMyProfile();

  }, [fetchMyProfile]);

  // Citas de hoy (diseño REV1: lo primero que ve el médico)
  const [today, setToday] = useState(null);
  const [arrived, setArrived] = useState(null);
  const [paidToday, setPaidToday] = useState(null);
  useEffect(() => {
    let alive = true;
    const todayYmd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
    const nowHm = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
    appointmentService.getDoctorToday()
      .then((res) => {
        if (!alive) return;
        const list = (res?.data || []).filter((a) => !String(a.status).startsWith('cancelled') && a.status !== 'rescheduled');
        const upcoming = list
          .filter((a) => ['pending', 'confirmed', 'scheduled'].includes(a.status) && String(a.appointmentTime).slice(0, 5) >= nowHm)
          .sort((a, b) => String(a.appointmentTime).localeCompare(String(b.appointmentTime)))[0] || null;
        setToday({ total: list.length, next: upcoming });
      })
      .catch(() => alive && setToday(null));
    api.get('/waiting-room/queue')
      .then((res) => { if (alive) setArrived((res.data?.data?.queue || []).filter((q) => q.status === 'checked_in').length); })
      .catch(() => {});
    paymentService.listHistory({ from: todayYmd, to: todayYmd, page: 1 })
      .then((res) => { if (alive && res?.success) setPaidToday(Number(res.data?.totals?.approvedUsd || 0)); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Si el estado de verificación cambió, la sesión guardada se pone al día (para los avisos de otras pantallas)
  useEffect(() => {
    const saved = user?.profile?.verificationStatus;
    if (profile?.verificationStatus && saved && profile.verificationStatus !== saved) refreshUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.verificationStatus]);

  const slug = profile?.publicSlug || null;
  const publicPageUrl = slug ? `${window.location.origin}/dr/${slug}` : null;

  const handleShareWhatsApp = () => {
    if (!publicPageUrl) return;
    const text = `Hola, te comparto mi perfil y enlace para agendar citas médicas en CitaMed: ${publicPageUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleCopyLink = () => {
    if (!publicPageUrl) return;
    navigator.clipboard.writeText(publicPageUrl);
    toast.success('Enlace a tu página pública copiado');
  };

  const firstName = profile?.firstName || user?.profile?.firstName || user?.firstName || '';
  const lastName = profile?.lastName || user?.profile?.lastName || user?.lastName || '';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const greetName = `${doctorTitle(genderOf(user) || genderOf(profile))} ${lastName || firstName}`.trim();

  const verified = profile?.isVerified === true;
  const verification = profile && !verified ? (VERIFICATION[profile.verificationStatus] || VERIFICATION.unverified) : null;

  const tasks = buildSetupTasks(profile, { onSharePublicPage: handleShareWhatsApp }).filter((t) => t.id !== 'documents');

  const reviews = profile?.totalReviews || 0;
  const rating = reviews > 0 && profile?.averageRating ? parseFloat(profile.averageRating).toFixed(1) : null;

  const nextTask = tasks.find((t) => !t.optional && !t.done && TASK_UI[t.id]);
  const requiredTasks = tasks.filter((t) => !t.optional);
  const doneCount = requiredTasks.filter((t) => t.done).length;
  const nextPatient = today?.next?.patient ? `${today.next.patient.firstName || ''} ${today.next.patient.lastName || ''}`.trim() : '';
  const NextIcon = nextTask ? TASK_UI[nextTask.id].icon : null;

  // Diseño REV1 de Nacho (pantalla 20): lo primero es el día del médico, no la configuración
  return (
    <div className="min-h-screen" style={{ backgroundColor: '#F2F6F8' }}>
      <DoctorShell profile={profile} />
      <ScreenHero eyebrow={`${greeting}, ${greetName}`} title={!today ? ' ' : today.total === 0 ? 'Hoy no tienes citas' : `Hoy tienes ${plural(today.total, 'cita')}`}>
        {today?.next && nextPatient && (
          <p className="mt-2 text-white/80">La próxima: {nextPatient} a las {formatTime12(today.next.appointmentTime)}</p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3 max-w-md">
          <Link to="/medico/sala-espera" className="flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5F59] py-3.5 font-bold text-white"><Armchair className="w-5 h-5" /> Abrir sala</Link>
          <Link to="/medico/agenda" className="flex items-center justify-center rounded-xl border border-white/30 hover:bg-white/10 py-3.5 font-bold text-white">Ver agenda</Link>
        </div>
      </ScreenHero>

      <main className="min-w-0 max-w-3xl mx-auto px-5 py-5 space-y-3">
        {user?.emailVerified === false && <EmailVerifyCard returnTo="/medico/dashboard" />}
        <SubscriptionCard />
        {/* Tres datos rápidos */}
        <div className="grid grid-cols-3 gap-3">
          <Stat value={arrived ?? '–'} label={arrived === 1 ? 'llegó' : 'llegaron'} to="/medico/sala-espera" />
          <Stat value={paidToday == null ? '–' : `$${paidToday.toLocaleString('es-VE', { maximumFractionDigits: 2 })}`} label="cobrado hoy" to="/medico/cobros" />
          <Stat value={rating ? <>{rating.replace('.', ',')}<Star className="inline w-5 h-5 -mt-1 ml-0.5 fill-current" /></> : '–'} label={reviews === 1 ? 'reseña' : 'reseñas'} to="/medico/reputacion" />
        </div>

        {/* Verificación profesional (solo si falta) */}
        {verification && (
          <section className="bg-white rounded-2xl p-4 shadow-sm flex items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center shrink-0"><ShieldCheck className="w-6 h-6" /></span>
            <span className="flex-1 min-w-0">
              <span className="block font-bold text-[#0B2D4A]">Verificación: {verification.pill.toLowerCase()}</span>
              <span className="block text-sm text-slate-500">{verification.text}</span>
            </span>
            <Link to="/medico/verificacion" className="shrink-0 rounded-full bg-[#0F766E] px-4 py-1.5 text-sm font-bold text-white">{verification.action}</Link>
          </section>
        )}

        {/* Configuración: un solo paso pendiente */}
        {nextTask && (
          <section className="bg-white rounded-2xl p-4 shadow-sm flex items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center shrink-0"><NextIcon className="w-6 h-6" /></span>
            <span className="flex-1 min-w-0">
              <span className="block font-bold text-[#0B2D4A]">Te falta{TASK_UI[nextTask.id].many ? 'n' : ''} {TASK_UI[nextTask.id].title.charAt(0).toLowerCase() + TASK_UI[nextTask.id].title.slice(1)}</span>
              <span className="block text-sm text-slate-500">Paso {doneCount + 1} de {requiredTasks.length} para completar tu perfil</span>
            </span>
            {nextTask.to
              ? <Link to={nextTask.to} className="shrink-0 rounded-full bg-[#0F766E] px-4 py-1.5 text-sm font-bold text-white">{TASK_UI[nextTask.id].action}</Link>
              : <button type="button" onClick={nextTask.onClick} className="shrink-0 rounded-full bg-[#0F766E] px-4 py-1.5 text-sm font-bold text-white">{TASK_UI[nextTask.id].action}</button>}
          </section>
        )}

        {/* Con todo listo: compartir la página pública */}
        {!nextTask && publicPageUrl && (
          <section className="bg-white rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center shrink-0"><Link2 className="w-6 h-6" /></span>
            <span className="flex-1 min-w-0">
              <span className="block font-bold text-[#0B2D4A]">Tu página pública</span>
              <span className="block text-sm text-slate-500">Compártela por WhatsApp para recibir citas.</span>
            </span>
            <span className="flex gap-2">
              <button type="button" onClick={handleShareWhatsApp} className="rounded-full bg-[#0F766E] px-4 py-1.5 text-sm font-bold text-white">Compartir</button>
              <button type="button" onClick={handleCopyLink} className="rounded-full border border-slate-300 px-4 py-1.5 text-sm font-bold text-[#0B2D4A]">Copiar</button>
            </span>
          </section>
        )}
      </main>
    </div>
  );
}

function Stat({ value, label, to }) {
  return (
    <Link to={to} className="bg-white rounded-2xl p-4 shadow-sm hover:shadow transition">
      <span className="block text-2xl font-extrabold text-[#0B2D4A]">{value}</span>
      <span className="block text-sm text-slate-500">{label}</span>
    </Link>
  );
}

export default DashboardMedico;
