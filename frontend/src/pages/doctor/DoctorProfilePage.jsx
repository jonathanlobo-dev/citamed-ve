/**
 * DoctorProfilePage - CITAMED.VE
 * M02 Sub-Partida 3.1 - Perfil Médico Completo
 *
 * Página pública del perfil de un doctor - Diseño Enterprise Premium
 */

import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate, Navigate } from 'react-router-dom';
import { canBookAsPatient, isNotBooking, NOT_BOOKING_TEXT } from '../../utils/bookingAccess';
import { useAuth } from '../../context/AuthContext';
import { motion } from 'framer-motion';
import {
  User,
  MapPin,
  Mail,
  Globe,
  Clock,
  Star,
  Award,
  GraduationCap,
  Briefcase,
  Calendar,
  Video,
  Home,
  Shield,
  ShieldCheck,
  ChevronRight,
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  Heart,
  MessageCircle,
  Share2,
  Languages,
  Stethoscope,
  Building2,
  BadgeCheck,
  Check,
  TrendingUp,
  Users,
  ThumbsUp
} from 'lucide-react';
import Navbar from '../../components/common/Navbar/Navbar';
import { getPublicReviews } from '../../services/reviewsService';
import useDoctorProfile from '../../hooks/useDoctorProfile';
import { buildWhatsAppUrl } from '../../utils/whatsapp';
import { doctorTitle, genderOf } from '../../utils/doctorTitle';

// Componente de estadísticas destacadas
const StatCard = ({ icon: Icon, value, label, color }) => (
  <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
    <div className={`w-10 h-10 mx-auto mb-2 rounded-lg ${color} flex items-center justify-center`}>
      <Icon className="w-5 h-5 text-white" />
    </div>
    <div className="text-2xl font-bold text-white">{value}</div>
    <div className="text-sm text-white/70">{label}</div>
  </div>
);

// Badge de verificación
const VerificationBadge = ({ isVerified, verificationStatus }) => {
  if (isVerified || verificationStatus === 'approved') {
    return (
      <div className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-100 px-3 py-1.5 rounded-full text-sm font-medium">
        <ShieldCheck className="w-4 h-4" />
        Médico Verificado
      </div>
    );
  }
  return null;
};

// Componente de Badge para especialidades
const SpecialtyBadge = ({ specialty, isPrimary }) => {
  const label = typeof specialty === 'string'
    ? specialty
    : (typeof specialty?.name === 'string'
        ? specialty.name
        : (typeof specialty?.name?.name === 'string' ? specialty.name.name : 'Medicina General'));

  return (
    <span className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold ${
      isPrimary
        ? 'bg-white text-teal-700 shadow-lg'
        : 'bg-white/20 text-white backdrop-blur-sm'
    }`}>
      {isPrimary && <Star className="w-3.5 h-3.5 mr-1.5 text-amber-500 fill-current" />}
      {label}
    </span>
  );
};

// Componente de sección con icono
const SectionHeader = ({ icon: Icon, title, color = 'teal' }) => (
  <div className="flex items-center gap-3 mb-6">
    <div className={`w-12 h-12 rounded-xl bg-${color}-50 flex items-center justify-center`}>
      <Icon className={`w-6 h-6 text-${color}-600`} />
    </div>
    <h3 className="text-xl font-bold text-gray-900">{title}</h3>
  </div>
);

// Componente de Educación mejorado
const EducationItem = ({ education }) => (
  <div className="flex gap-4 p-4 bg-gradient-to-r from-blue-50 to-transparent rounded-xl border border-blue-100">
    <div className="p-3 bg-blue-100 rounded-xl h-fit">
      <GraduationCap className="w-6 h-6 text-blue-600" />
    </div>
    <div className="flex-1">
      <h4 className="font-bold text-gray-900 text-lg">{education.degree}</h4>
      <p className="text-blue-600 font-medium">{education.institution}</p>
      <div className="flex items-center gap-2 mt-2 text-sm text-gray-500">
        <Calendar className="w-4 h-4" />
        <span>{education.startYear} - {education.endYear || 'Presente'}</span>
        {education.country && (
          <>
            <span className="text-gray-300">•</span>
            <MapPin className="w-4 h-4" />
            <span>{education.country}</span>
          </>
        )}
      </div>
    </div>
  </div>
);

// Componente de Experiencia mejorado
const ExperienceItem = ({ experience }) => (
  <div className="flex gap-4 p-4 bg-gradient-to-r from-teal-50 to-transparent rounded-xl border border-teal-100">
    <div className="p-3 bg-teal-100 rounded-xl h-fit">
      <Briefcase className="w-6 h-6 text-teal-600" />
    </div>
    <div className="flex-1">
      <div className="flex items-center gap-3">
        <h4 className="font-bold text-gray-900 text-lg">{experience.position}</h4>
        {experience.isCurrent && (
          <span className="text-xs bg-green-100 text-green-700 px-2.5 py-1 rounded-full font-semibold">
            Actualmente
          </span>
        )}
      </div>
      <p className="text-teal-600 font-medium">{experience.institution}</p>
      <div className="flex items-center gap-2 mt-2 text-sm text-gray-500">
        <Clock className="w-4 h-4" />
        <span>
          {new Date(experience.startDate).toLocaleDateString('es-VE', { month: 'short', year: 'numeric' })}
          {' → '}
          {experience.endDate
            ? new Date(experience.endDate).toLocaleDateString('es-VE', { month: 'short', year: 'numeric' })
            : 'Presente'}
        </span>
        {experience.city && (
          <>
            <span className="text-gray-300">•</span>
            <MapPin className="w-4 h-4" />
            <span>{experience.city}</span>
          </>
        )}
      </div>
    </div>
  </div>
);

// Tarjeta de servicio/precio
const ServicePriceCard = ({ icon: Icon, title, price, description, color, available = true }) => (
  <div className={`relative overflow-hidden rounded-2xl border-2 ${available ? 'border-gray-100 bg-white' : 'border-gray-100 bg-gray-50 opacity-60'} p-5 transition-all hover:border-teal-200 hover:shadow-lg`}>
    <div className={`w-14 h-14 rounded-2xl ${color} flex items-center justify-center mb-4`}>
      <Icon className="w-7 h-7 text-white" />
    </div>
    <h4 className="font-bold text-gray-900 text-lg mb-1">{title}</h4>
    <p className="text-sm text-gray-500 mb-3">{description}</p>
    {available && price > 0 ? (
      <div className="flex items-baseline gap-1">
        <span className="text-3xl font-bold text-teal-600">${parseFloat(price).toFixed(2)}</span>
        <span className="text-gray-400 text-sm">USD</span>
      </div>
    ) : (
      <span className="text-gray-400 text-sm">No disponible</span>
    )}
  </div>
);

// Componente de Disponibilidad mejorado
const AvailabilityCard = ({ availability }) => {
  if (!availability) return null;

  const dayNames = {
    0: 'Domingo', 1: 'Lunes', 2: 'Martes', 3: 'Miércoles',
    4: 'Jueves', 5: 'Viernes', 6: 'Sábado'
  };

  const days = Object.entries(availability).filter(([_, data]) => data.available);

  if (days.length === 0) {
    // Sin horario publicado: se dice en vez de dejar la tarjeta vacía (QA PAC-UX-002)
    return (
      <p className="text-sm text-gray-600">
        Este médico todavía no ha publicado su horario aquí. Los días y horas disponibles se ven al agendar.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {days.map(([dayNum, data]) => (
        <div key={dayNum} className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-xl p-4 border border-teal-100">
          <div className="flex items-center gap-2 mb-3">
            <Calendar className="w-5 h-5 text-teal-600" />
            <p className="font-bold text-teal-800">{dayNames[dayNum] || data.dayNameShort}</p>
          </div>
          <div className="space-y-2">
            {data.schedules?.map((schedule, idx) => (
              <div key={idx} className="flex items-center gap-2 text-sm">
                <Clock className="w-4 h-4 text-gray-400" />
                <span className="text-gray-700 font-medium">{schedule.start} - {schedule.end}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

// Componente principal
const DoctorProfilePage = () => {
  const { doctorId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    profile,
    loading,
    error,
    availability,
    fetchProfile,
    fetchAvailability
  } = useDoctorProfile();

  const [activeTab, setActiveTab] = useState('info');
  const [reviewSummary, setReviewSummary] = useState({ average: 0, total: 0 });
  const [topReview, setTopReview] = useState(null);

  useEffect(() => {
    if (doctorId) {
      fetchProfile(parseInt(doctorId));
      fetchAvailability(parseInt(doctorId));
    }
  }, [doctorId, fetchProfile, fetchAvailability]);

  // Nota y reseñas leídas de las reseñas mismas (no del total guardado en el perfil, DEF-44)
  useEffect(() => {
    const profileId = profile?.id;
    if (!profileId) return undefined;
    let cancelled = false;
    getPublicReviews(profileId, { hasComment: 'true' }, { limit: 1 })
      .then((res) => {
        if (cancelled) return;
        const data = res?.data || {};
        setReviewSummary({ average: Number(data.stats?.average) || 0, total: Number(data.stats?.total) || 0 });
        setTopReview(data.reviews?.find((r) => r.comment) || null);
      })
      .catch(() => {
        if (cancelled) return;
        const avg = Number(profile?.averageRating) || 0;
        setReviewSummary({ average: avg, total: avg > 0 ? Number(profile?.totalReviews) || 0 : 0 });
      });
    return () => { cancelled = true; };
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex items-center justify-center py-32">
          <div className="text-center">
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 animate-pulse flex items-center justify-center">
              <Stethoscope className="w-10 h-10 text-white animate-bounce" />
            </div>
            <p className="text-gray-500 font-medium">Cargando perfil del doctor...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex items-center justify-center py-32">
          <div className="text-center max-w-md mx-auto px-4">
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-red-100 flex items-center justify-center">
              <AlertCircle className="w-10 h-10 text-red-500" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Perfil no encontrado</h2>
            <p className="text-gray-500 mb-6">{error || 'El médico que buscas no existe o no está disponible.'}</p>
            <button
              onClick={() => navigate('/directorio')}
              className="inline-flex items-center gap-2 bg-teal-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-teal-700 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
              Volver al directorio
            </button>
          </div>
        </div>
      </div>
    );
  }

  // El perfil con enlace propio tiene una sola página: /dr/:slug
  if (profile.publicSlug && String(profile.id) === String(parseInt(doctorId, 10))) {
    return <Navigate to={`/dr/${profile.publicSlug}`} replace />;
  }
  const canBook = canBookAsPatient(user);

  // Número del consultorio que el médico decidió publicar (nunca el personal)
  const waUrl = buildWhatsAppUrl(profile.whatsappNumber, `Hola ${profile.firstName || ''}, te escribo desde CitaMed.`);

  const tabs = [
    { id: 'info', label: 'Información', icon: User },
    { id: 'services', label: 'Servicios y Tarifas', icon: Briefcase },
    { id: 'schedule', label: 'Horarios', icon: Calendar },
    { id: 'location', label: 'Ubicación', icon: MapPin }
  ];

  const lowestFeeRaw = Math.min(
    ...[profile.consultationFee, profile.priceTeleconsultation].map(Number).filter((n) => n > 0),
    Infinity
  );
  const lowestFee = Number.isFinite(lowestFeeRaw) ? lowestFeeRaw : 0;

  // Calcular estadísticas
  const stats = {
    experience: profile.experienceYears || 0,
    rating: profile.averageRating ? parseFloat(profile.averageRating).toFixed(1) : null,
    reviews: profile.totalReviews || 0,
    patients: profile.totalPatients || 0
  };

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />

      {/* Franja azul (diseño REV1 de Nacho, pantalla 05): foto, sello, nombre,
          nota con reseñas y precio, y debajo Agendar cita con una reseña real. */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-8 pb-7 text-center">
          <div className="mx-auto w-28 h-28 rounded-full border-4 border-[#00BFA6] bg-[#0F766E] overflow-hidden flex items-center justify-center">
            {profile.profilePhoto ? (
              <img src={profile.profilePhoto} alt={`${doctorTitle(genderOf(profile))} ${profile.firstName}`} className="w-full h-full object-cover" />
            ) : (
              <span className="text-4xl font-extrabold">{`${profile.firstName?.[0] || ''}${profile.lastName?.[0] || ''}`.toUpperCase()}</span>
            )}
          </div>
          {(profile.isVerified || profile.verificationStatus === 'approved') && (
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-[#5EEAD4]">
              <Check className="w-4 h-4" /> Médico verificado
            </span>
          )}
          <h1 className="mt-2 text-3xl font-extrabold leading-tight">
            {doctorTitle(genderOf(profile))} {profile.firstName} {profile.lastName}
          </h1>
          <p className="mt-1 text-white/75">
            {profile.specialtiesList?.[0]?.name || profile.specialtiesList?.[0] || profile.specialty?.name || profile.specialty || 'Medicina general'}
            {profile.city && ` · ${profile.city}`}
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <div className="rounded-xl bg-white/10 px-5 py-2.5 min-w-[6.5rem]">
              {reviewSummary.total > 0 ? (
                <>
                  <p className="text-2xl font-extrabold">{reviewSummary.average.toFixed(1).replace('.', ',')} <span className="text-[#FF8A00]">★</span></p>
                  <p className="text-xs text-white/70">{reviewSummary.total === 1 ? '1 reseña' : `${reviewSummary.total} reseñas`}</p>
                </>
              ) : (
                <>
                  <p className="text-lg font-extrabold leading-8">Nuevo</p>
                  <p className="text-xs text-white/70">en CitaMed</p>
                </>
              )}
            </div>
            {lowestFee > 0 && (
              <div className="rounded-xl bg-white/10 px-5 py-2.5 min-w-[6.5rem]">
                <p className="text-2xl font-extrabold">${Number.isInteger(lowestFee) ? lowestFee : lowestFee.toFixed(2)}</p>
                <p className="text-xs text-white/70">la consulta</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-5 pt-5 pb-4 space-y-3">
        {isNotBooking(profile) ? (
          <p className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center font-semibold text-amber-800">{NOT_BOOKING_TEXT}</p>
        ) : (profile.hasSchedule === false || profile.isVerified === false) ? (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center">
            <p className="font-semibold text-amber-800">Aún no tiene agenda abierta</p>
            <p className="text-sm text-amber-700 mt-1">Este médico todavía no ha publicado sus horarios.</p>
          </div>
        ) : canBook && (
          <button
            type="button"
            onClick={() => navigate(`/agendar/${profile?.id || doctorId}`)}
            className="w-full rounded-2xl bg-[#0F766E] py-4 text-lg font-bold text-white hover:bg-[#0B5F59] flex items-center justify-center gap-2"
          >
            <Calendar className="w-5 h-5" />
            Agendar cita
          </button>
        )}
        {waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full rounded-2xl border border-slate-200 bg-white py-3 font-semibold text-[#0B2D4A] flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-5 h-5 text-emerald-600" />
            Escribir al consultorio
          </a>
        )}
        {topReview && (
          <figure className="rounded-2xl bg-white shadow-sm p-4">
            <blockquote className="font-bold text-[#0B2D4A]">«{topReview.comment}»</blockquote>
            <figcaption className="mt-1 text-sm text-slate-500">
              <span className="text-[#FF8A00]">{'★'.repeat(Math.round(topReview.overallRating || 5))}</span> · Paciente verificado
            </figcaption>
          </figure>
        )}
      </div>

      {/* Tabs de navegación */}
      <div className="sticky top-0 z-20 bg-white border-b shadow-sm">
        <div className="max-w-6xl mx-auto px-4">
          <nav className="flex gap-1 overflow-x-auto">
            {tabs.map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-5 py-4 font-medium border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-teal-500 text-teal-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Contenido principal */}
      <div className="max-w-6xl mx-auto px-4 py-10">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          {/* Tab: Información */}
          {activeTab === 'info' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Columna principal */}
              <div className="lg:col-span-2 space-y-8">
                {/* Sobre mí */}
                {profile.bio && (
                  <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
                    <SectionHeader icon={User} title="Sobre mí" />
                    <p className="text-gray-600 text-lg leading-relaxed whitespace-pre-line">
                      {profile.bio}
                    </p>
                  </div>
                )}

                {/* Formación Académica */}
                {profile.education?.length > 0 && (
                  <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
                    <SectionHeader icon={GraduationCap} title="Formación Académica" color="blue" />
                    <div className="space-y-4">
                      {profile.education.map((edu, idx) => (
                        <EducationItem key={idx} education={edu} />
                      ))}
                    </div>
                  </div>
                )}

                {/* Experiencia Profesional */}
                {profile.experience?.length > 0 && (
                  <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
                    <SectionHeader icon={Briefcase} title="Experiencia Profesional" color="purple" />
                    <div className="space-y-4">
                      {profile.experience.map((exp, idx) => (
                        <ExperienceItem key={idx} experience={exp} />
                      ))}
                    </div>
                  </div>
                )}

                {/* Mensaje si no hay info adicional */}
                {!profile.bio && !profile.education?.length && !profile.experience?.length && (
                  <div className="bg-white rounded-2xl p-12 shadow-sm border border-gray-100 text-center">
                    <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-gray-100 flex items-center justify-center">
                      <User className="w-10 h-10 text-gray-400" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-2">Información en proceso</h3>
                    <p className="text-gray-500 max-w-md mx-auto">
                      Este médico aún está completando su perfil.
                    </p>
                  </div>
                )}
              </div>

              {/* Sidebar */}
              <div className="space-y-6">
                {/* Especialidades */}
                {(profile.specialtiesList?.length > 0 || profile.specialty) && (
                  <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                      <Stethoscope className="w-5 h-5 text-teal-600" />
                      Especialidades
                    </h3>
                    <div className="space-y-2">
                      {profile.specialtiesList?.map((spec, idx) => (
                        <div key={idx} className="flex items-center gap-3 p-3 bg-teal-50 rounded-xl">
                          <CheckCircle className="w-5 h-5 text-teal-600" />
                          <span className="font-medium text-teal-800">{spec.name}</span>
                          {spec.isPrimary && (
                            <span className="text-xs bg-teal-200 text-teal-700 px-2 py-0.5 rounded-full">Principal</span>
                          )}
                        </div>
                      ))}
                      {profile.specialty && !profile.specialtiesList?.length && (
                        <div className="flex items-center gap-3 p-3 bg-teal-50 rounded-xl">
                          <CheckCircle className="w-5 h-5 text-teal-600" />
                          <span className="font-medium text-teal-800">
                            {profile.specialty?.name || (typeof profile.specialty === 'string' ? profile.specialty : 'Medicina General')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Idiomas */}
                {profile.languages?.length > 0 && (
                  <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                      <Languages className="w-5 h-5 text-teal-600" />
                      Idiomas
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {profile.languages.map((lang, idx) => (
                        <span key={idx} className="bg-teal-50 text-teal-700 px-4 py-2 rounded-xl text-sm font-medium">
                          {lang}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Trust Signals */}
                <div className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-2xl p-6 border border-teal-100">
                  <h3 className="text-lg font-bold text-teal-900 mb-4">¿Por qué elegir a este médico?</h3>
                  <div className="space-y-3">
                    {(profile.isVerified || profile.verificationStatus === 'approved') && (
                      <div className="flex items-center gap-3 text-teal-700">
                        <ShieldCheck className="w-5 h-5" />
                        <span className="text-sm font-medium">Credenciales verificadas</span>
                      </div>
                    )}
                    {profile.acceptingNewPatients && (
                      <div className="flex items-center gap-3 text-teal-700">
                        <Users className="w-5 h-5" />
                        <span className="text-sm font-medium">Acepta nuevos pacientes</span>
                      </div>
                    )}
                    {profile.telemedicineEnabled && (
                      <div className="flex items-center gap-3 text-teal-700">
                        <Video className="w-5 h-5" />
                        <span className="text-sm font-medium">Consultas por video</span>
                      </div>
                    )}
                    {profile.acceptsInsurance && (
                      <div className="flex items-center gap-3 text-teal-700">
                        <Shield className="w-5 h-5" />
                        <span className="text-sm font-medium">Acepta seguros médicos</span>
                      </div>
                    )}
                    {stats.experience > 0 && (
                      <div className="flex items-center gap-3 text-teal-700">
                        <Award className="w-5 h-5" />
                        <span className="text-sm font-medium">{stats.experience}+ años de experiencia</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab: Servicios y Tarifas */}
          {activeTab === 'services' && (
            <div className="space-y-8">
              {/* Tarifas */}
              <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
                <SectionHeader icon={Briefcase} title="Servicios y Tarifas" color="teal" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <ServicePriceCard
                    icon={User}
                    title="Consulta Presencial"
                    price={profile.consultationFee}
                    description="Atención en consultorio"
                    color="bg-gradient-to-br from-teal-500 to-cyan-500"
                    available={profile.consultationFee > 0}
                  />
                  <ServicePriceCard
                    icon={Video}
                    title="Teleconsulta"
                    price={profile.priceTeleconsultation}
                    description="Consulta por videollamada"
                    color="bg-gradient-to-br from-blue-500 to-teal-500"
                    available={profile.telemedicineEnabled && profile.priceTeleconsultation > 0}
                  />
                  <ServicePriceCard
                    icon={Home}
                    title="Visita a Domicilio"
                    price={profile.priceHomeVisit}
                    description="Atención en tu hogar"
                    color="bg-gradient-to-br from-teal-500 to-pink-500"
                    available={profile.homeVisitsEnabled && profile.priceHomeVisit > 0}
                  />
                </div>
              </div>

              {/* Información adicional */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {profile.acceptsInsurance && (
                  <div className="bg-green-50 rounded-2xl p-6 border border-green-100">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-xl bg-green-500 flex items-center justify-center">
                        <Shield className="w-7 h-7 text-white" />
                      </div>
                      <div>
                        <h4 className="font-bold text-green-800 text-lg">Acepta Seguros Médicos</h4>
                        <p className="text-green-600 text-sm">Consulta disponibilidad de tu aseguradora</p>
                      </div>
                    </div>
                  </div>
                )}
                {profile.availableForEmergencies && (
                  <div className="bg-amber-50 rounded-2xl p-6 border border-amber-200">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-xl bg-amber-600 flex items-center justify-center">
                        <AlertCircle className="w-7 h-7 text-white" />
                      </div>
                      <div>
                        <h4 className="font-bold text-amber-900 text-lg">Acepta casos urgentes</h4>
                        <p className="text-amber-800 text-sm">Según su disponibilidad. Si es grave, ve ya al centro de salud más cercano.</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab: Horarios */}
          {activeTab === 'schedule' && (
            <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
              <SectionHeader icon={Calendar} title="Horarios de Atención" color="green" />
              {availability ? (
                <AvailabilityCard availability={availability} />
              ) : (
                <div className="text-center py-12">
                  <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-gray-100 flex items-center justify-center">
                    <Calendar className="w-10 h-10 text-gray-400" />
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">Horarios no disponibles</h3>
                  <p className="text-gray-500 max-w-md mx-auto">
                    Este médico aún no ha configurado sus horarios de atención. Contacta directamente para agendar una cita.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Tab: Ubicación */}
          {activeTab === 'location' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
                <SectionHeader icon={Building2} title="Consultorio" color="red" />

                {profile.clinicName || profile.clinicAddress || profile.city ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Info del consultorio */}
                    <div className="space-y-4">
                      {profile.clinicName && (
                        <div className="flex items-start gap-4 p-4 bg-gray-50 rounded-xl">
                          <Building2 className="w-6 h-6 text-gray-400 mt-0.5" />
                          <div>
                            <p className="font-bold text-gray-900 text-lg">{profile.clinicName}</p>
                            <p className="text-gray-500 text-sm">Nombre del consultorio</p>
                          </div>
                        </div>
                      )}

                      {profile.clinicAddress && (
                        <div className="flex items-start gap-4 p-4 bg-gray-50 rounded-xl">
                          <MapPin className="w-6 h-6 text-red-500 mt-0.5" />
                          <div>
                            <p className="font-medium text-gray-900">{profile.clinicAddress}</p>
                            <p className="text-gray-600">{profile.city}{profile.state && `, ${profile.state}`}</p>
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                ) : (
                  <div className="text-center py-12">
                    <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-gray-100 flex items-center justify-center">
                      <MapPin className="w-10 h-10 text-gray-400" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-2">Ubicación no disponible</h3>
                    <p className="text-gray-500 max-w-md mx-auto">
                      Este médico aún no ha agregado la ubicación de su consultorio.
                    </p>
                  </div>
                )}
              </div>

              {/* Fotos del consultorio */}
              {profile.officePhotos?.length > 0 && (
                <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
                  <h3 className="text-xl font-bold text-gray-900 mb-6">Fotos del Consultorio</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {profile.officePhotos.map((photo, idx) => (
                      <div key={idx} className="aspect-square rounded-xl overflow-hidden bg-gray-100">
                        <img
                          src={photo}
                          alt={`Consultorio ${idx + 1}`}
                          className="w-full h-full object-cover hover:scale-110 transition-transform duration-300"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </div>

      {/* CTA Flotante móvil */}
      <div className="lg:hidden fixed left-0 right-0 bg-white border-t shadow-lg p-4 z-30" style={{ bottom: 'var(--patient-bottom-h, 0px)' }}>
        <div className="flex gap-3">
          {isNotBooking(profile) ? (
            <p className="flex-1 text-center text-sm font-semibold text-amber-700 self-center">{NOT_BOOKING_TEXT}</p>
          ) : (profile.hasSchedule === false || profile.isVerified === false) ? (
            <p className="flex-1 text-center text-sm font-semibold text-amber-700 self-center">Aún no tiene agenda abierta</p>
          ) : canBook && (
            <button
              onClick={() => navigate(`/agendar/${profile?.id || doctorId}`)}
              className="flex-1 bg-[#0F766E] text-white py-3 rounded-2xl font-bold flex items-center justify-center gap-2"
            >
              <Calendar className="w-5 h-5" />
              Agendar cita
            </button>
          )}
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-green-500 text-white p-3 rounded-xl"
              title="Escribir al consultorio por WhatsApp"
            >
              <MessageCircle className="w-6 h-6" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

export default DoctorProfilePage;
