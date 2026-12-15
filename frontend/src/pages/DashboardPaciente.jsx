/**
 * DashboardPaciente - CitaMed
 * Inicio del paciente (diseño REV1, 15/12/2026): arriba la próxima cita con «Ver mi cita» y
 * «Cómo llegar»; debajo cuatro accesos con íconos de marca. Los módulos sin construir no se muestran.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, FileText, Activity, Search, User, MapPin, Armchair } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/common/Navbar/Navbar';
import appointmentService from '../services/appointmentService';
import { formatTime12, longDayYmd } from '../utils/appointmentLabels';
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
  { title: 'Buscar médico', icon: Search, path: '/directorio' },
  { title: 'Mis citas', icon: Calendar, path: '/paciente/mis-citas' },
  { title: 'Mi historia', icon: Activity, path: '/paciente/mi-historia' },
  { title: 'Mi perfil', icon: User, path: '/paciente/perfil' },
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

  const ymd = next ? String(next.appointmentDate).slice(0, 10) : '';
  const isToday = next && ymd === new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
  const doctor = next?.doctor || next?.doctorProfile?.user || {};
  const doctorName = next ? `${doctorTitle(doctor.gender)} ${doctor.firstName || next.doctorProfile?.firstName || ''} ${doctor.lastName || next.doctorProfile?.lastName || ''}`.replace(/\s+/g, ' ').trim() : '';
  const place = next ? displayAddress(next.clinicLocation?.addressLine1, next.locationAddress) : '';
  const mapsUrl = next && realAddress(next.clinicLocation?.addressLine1 || next.locationAddress)
    ? buildMapsUrl({ clinicName: next.clinic?.commercialName || next.clinicLocation?.name, address: next.clinicLocation?.addressLine1 || next.locationAddress, city: next.clinicLocation?.city })
    : null;

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        <h1 className="text-3xl font-extrabold text-[#0B2D4A]">Hola{firstName ? `, ${firstName}` : ''}</h1>

        {/* Próxima cita */}
        {next === undefined ? (
          <div className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        ) : next ? (
          <section className="rounded-2xl bg-[#0B2D4A] text-white p-5">
            <p className="text-xs font-bold tracking-[0.16em] uppercase text-[#00BFA6]">{isToday ? 'Tu cita de hoy' : 'Tu próxima cita'}</p>
            <p className="mt-2 text-2xl font-extrabold first-letter:uppercase">{longDayYmd(ymd)} · {formatTime12(next.appointmentTime)}</p>
            <p className="mt-1 text-white/85">{doctorName}</p>
            {place && <p className="mt-1 text-sm text-white/70 flex items-start gap-1.5"><MapPin className="w-4 h-4 mt-0.5 shrink-0" />{place}</p>}
            {next.status === 'pending' && <p className="mt-2 inline-block rounded-full bg-amber-100 text-amber-900 text-xs font-semibold px-3 py-1">Por confirmar</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {isToday && next.status !== 'pending' ? (
                <Link to={`/paciente/sala-espera/${next.id}`} className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5F59] px-5 py-3 font-bold"><Armchair className="w-5 h-5" /> Entrar a la sala</Link>
              ) : (
                <Link to="/paciente/mis-citas" className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5F59] px-5 py-3 font-bold"><Clock className="w-5 h-5" /> Ver mi cita</Link>
              )}
              {mapsUrl && (
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border-2 border-white/30 hover:bg-white/10 px-5 py-3 font-bold"><MapPin className="w-5 h-5" /> Cómo llegar</a>
              )}
            </div>
          </section>
        ) : (
          <section className="rounded-2xl bg-white border border-slate-200 p-5">
            <p className="text-lg font-bold text-[#0B2D4A]">No tienes citas próximas</p>
            <p className="mt-1 text-sm text-slate-600">Busca un médico y agenda en un minuto.</p>
            <Link to="/directorio" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5F59] px-5 py-3 font-bold text-white"><Search className="w-5 h-5" /> Buscar médico</Link>
          </section>
        )}

        {/* Accesos */}
        <div className="grid grid-cols-2 gap-3">
          {ACCESOS.map(({ title, icon: Icon, path }) => (
            <Link key={title} to={path} className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3 hover:border-[#0F766E] transition">
              <span className="w-11 h-11 rounded-xl bg-teal-50 text-[#0F766E] flex items-center justify-center shrink-0"><Icon className="w-5 h-5" /></span>
              <span className="font-bold text-[#0B2D4A]">{title}</span>
            </Link>
          ))}
        </div>

        <Link to="/paciente/mi-historia" className="flex items-center gap-2 text-sm font-semibold text-[#0F766E]">
          <FileText className="w-4 h-4" /> Tus récipes y documentos están en Mi historia
        </Link>
      </main>
    </div>
  );
}

export default DashboardPaciente;
