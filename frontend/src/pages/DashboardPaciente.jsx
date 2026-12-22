/**
 * DashboardPaciente - CitaMed
 * Inicio del paciente igual a la propuesta REV1 de Nacho (pantalla 10): franja azul con «Hola, Nombre»,
 * «Tu próxima cita es el jueves», «Ver mi cita» y «Cómo llegar»; debajo cuatro accesos con íconos de marca.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, FileText, Search, Armchair } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import EmailVerifyCard from '../components/common/EmailVerifyCard';
import Navbar from '../components/common/Navbar/Navbar';
import appointmentService from '../services/appointmentService';
import { formatTime12, whenPhrase } from '../utils/appointmentLabels';
import ScreenHero from '../components/common/ScreenHero';
import { doctorTitle } from '../utils/doctorTitle';
import { displayAddress, realAddress } from '../utils/clinicAddress';
import { buildMapsUrl } from '../utils/maps';

const ACTIVE = ['pending', 'confirmed', 'scheduled', 'in_progress'];

/** La próxima cita activa (hoy o después), la más cercana primero. */
export function nextAppointment(list, todayYmd) {
  return (list || [])
    .filter((a) => ACTIVE.includes(a.status) && String(a.appointmentDate).slice(0, 10) >= todayYmd)
    .sort((a, b) => `${String(a.appointmentDate).slice(0, 10)} ${a.appointmentTime}`.localeCompare(`${String(b.appointmentDate).slice(0, 10)} ${b.appointmentTime}`))[0] || null;
}

const ACCESOS = [
  { title: 'Buscar médico', hint: 'Por especialidad o ciudad', icon: Search, path: '/directorio' },
  { title: 'Agendar cita', hint: 'En minutos', icon: Calendar, path: '/directorio' },
  { title: 'Sala de espera', hint: 'Tu turno en vivo', icon: Armchair, path: '/paciente/sala-espera' },
  { title: 'Mi historia', hint: 'Consultas y récipes', icon: FileText, path: '/paciente/mi-historia' },
];

function DashboardPaciente() {
  const { user } = useAuth();
  const firstName = user?.profile?.firstName || user?.firstName || '';
  const [next, setNext] = useState(undefined);

  useEffect(() => {
    let alive = true;
    const todayYmd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
    appointmentService.getMyAppointments({ all: 'true' })
      .then((res) => { if (alive) setNext(nextAppointment(Array.isArray(res?.data) ? res.data : [], todayYmd)); })
      .catch(() => { if (alive) setNext(null); });
    return () => { alive = false; };
  }, []);

  const todayYmd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
  const ymd = next ? String(next.appointmentDate).slice(0, 10) : '';
  const isToday = next && ymd === todayYmd;
  const doctor = next?.doctor || next?.doctorProfile?.user || {};
  const doctorName = next ? `${doctorTitle(doctor.gender)} ${doctor.firstName || next.doctorProfile?.firstName || ''} ${doctor.lastName || next.doctorProfile?.lastName || ''}`.replace(/\s+/g, ' ').trim() : '';
  const place = next ? displayAddress(next.clinicLocation?.addressLine1, next.locationAddress) : '';
  // La misma dirección que se muestra: se salta el texto de relleno
  const mapsAddress = realAddress(next?.clinicLocation?.addressLine1) || realAddress(next?.locationAddress);
  const mapsUrl = mapsAddress
    ? buildMapsUrl({ clinicName: next.clinic?.commercialName || next.clinicLocation?.name, address: mapsAddress, city: next.clinicLocation?.city })
    : null;

  const when = next ? whenPhrase(ymd, todayYmd) : '';

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />

      {/* Franja azul con la próxima cita (diseño REV1, pantalla 10) */}
      <ScreenHero eyebrow={firstName ? `Hola, ${firstName}` : 'Hola'} title={next === undefined ? ' ' : next ? `Tu próxima cita es ${when}` : 'No tienes citas próximas'}>
        {next === undefined ? (
          <div className="mt-4 h-28 rounded-2xl bg-white/10 animate-pulse" />
        ) : next ? (
          <div className="mt-4 rounded-2xl bg-white/10 p-4">
            <p className="font-bold">{doctorName} · {formatTime12(next.appointmentTime)}</p>
            {place && <p className="text-sm text-white/75">{place}</p>}
            {next.status === 'pending' && <p className="mt-2 inline-block rounded-full bg-amber-100 text-amber-900 text-xs font-semibold px-3 py-1">Por confirmar</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {isToday && next.status !== 'pending' ? (
                <Link to={`/paciente/sala-espera/${next.id}`} className="flex items-center justify-center rounded-xl bg-[#0F766E] hover:bg-[#0B5F59] py-3 font-bold">Entrar a la sala</Link>
              ) : (
                <Link to="/paciente/mis-citas" className="flex items-center justify-center rounded-xl bg-[#0F766E] hover:bg-[#0B5F59] py-3 font-bold">Ver mi cita</Link>
              )}
              {mapsUrl ? (
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center rounded-xl border border-white/30 hover:bg-white/10 py-3 font-bold">Cómo llegar</a>
              ) : (
                <span className="flex items-center justify-center rounded-xl border border-white/15 py-3 font-bold text-white/40" title="El consultorio aún no tiene dirección">Cómo llegar</span>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <p className="text-white/80">Busca un médico y agenda en un minuto.</p>
            <Link to="/directorio" className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#0F766E] hover:bg-[#0B5F59] px-6 py-3 font-bold">Buscar médico</Link>
          </div>
        )}
      </ScreenHero>

      {/* Cuatro accesos */}
      <main className="max-w-3xl mx-auto px-5 py-5">
        {user?.emailVerified === false && <EmailVerifyCard returnTo="/dashboard" className="mb-4" />}
        <div className="grid grid-cols-2 gap-3">
          {ACCESOS.map(({ title, hint, icon: Icon, path }) => (
            <Link key={title} to={path} className="rounded-2xl bg-white p-4 shadow-sm hover:shadow transition">
              <span className="w-11 h-11 rounded-xl bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center"><Icon className="w-5 h-5" /></span>
              <span className="mt-3 block font-bold text-[#0B2D4A]">{title}</span>
              <span className="block text-sm text-slate-500 leading-snug">{hint}</span>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}

export default DashboardPaciente;
