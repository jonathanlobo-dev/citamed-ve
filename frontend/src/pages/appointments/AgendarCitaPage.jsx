import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  Check,
  AlertCircle,
  MapPin,
  Building2,
  Star,
  Loader,
  Users,
  Timer
} from 'lucide-react';
import Navbar from '../../components/common/Navbar/Navbar';
import { useAuth } from '../../context/AuthContext';
import appointmentService from '../../services/appointmentService';
import guestBookingService from '../../services/guestBookingService';
import GuestBookingDrawer from '../../components/appointments/GuestBookingDrawer';
import api from '../../services/api';
import { buildWhatsAppUrl } from '../../utils/whatsapp';
import toast from 'react-hot-toast';
import './AgendarCitaPage.css';
import { doctorTitle, genderOf } from '../../utils/doctorTitle';
import { formatTime12 } from '../../utils/appointmentLabels';

const AgendarCitaPage = () => {
  const { doctorId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rescheduleId = searchParams.get('reschedule');
  const { user, loading: authLoading } = useAuth();
  // Sin sesión se puede pedir la primera cita dando los datos (solo si el interruptor lo permite en App.jsx)
  const isGuest = !user;
  const [guestDrawerOpen, setGuestDrawerOpen] = useState(false);
  const [guestResult, setGuestResult] = useState(null);

  const [doctor, setDoctor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Booking state
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [reason, setReason] = useState('');
  const [bookingInProgress, setBookingInProgress] = useState(false);
  // Candado síncrono: el estado tarda un ciclo en actualizarse y un doble toque enviaba varias peticiones (DEF-11)
  const bookingLock = useRef(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [newAppointmentId, setNewAppointmentId] = useState(null);
  const [queueInfo, setQueueInfo] = useState(null); // Info de cola virtual
  const [confirmedNow, setConfirmedNow] = useState(false);

  // Nota: ProtectedRoute ya maneja la autenticacion, no necesitamos redirect aquí

  // Fetch doctor data
  useEffect(() => {
    const fetchDoctor = async () => {
      try {
        setLoading(true);
        const response = await api.get(`/doctors/${doctorId}`);
        setDoctor(response.data.data);
      } catch (err) {
        console.error('Error fetching doctor:', err);
        setError('No pudimos cargar la informacion del doctor.');
      } finally {
        setLoading(false);
      }
    };

    if (doctorId) {
      fetchDoctor();
    }
  }, [doctorId]);

  // Formateador de fecha local para evitar desfase de zona horaria (UTC-4 Venezuela)
  const formatLocalDate = (date) => {
    if (!date) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Verifica si un día de la semana tiene disponibilidad activa
  const getActiveAvailabilitiesForDay = (dayOfWeek) => {
    if (!Array.isArray(doctor?.availability)) return [];
    return doctor.availability.filter(a => Number(a.dayOfWeek) === dayOfWeek && a.isActive !== false);
  };

  // Verifica si una fecha tiene horarios disponibles futuros
  const isDateBookable = (date) => {
    if (!date) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const testDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (testDate < today) return false;

    const dayOfWeek = testDate.getDay();
    const dayAvailabilities = getActiveAvailabilitiesForDay(dayOfWeek);

    // Si el médico tiene configuraciones y este día no atiende
    if (doctor?.availability?.length > 0 && dayAvailabilities.length === 0) {
      return false;
    }

    // Si es hoy: verificar si la jornada laboral del médico ya terminó hoy
    const isTodayDate = testDate.toDateString() === today.toDateString();
    if (isTodayDate) {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      if (dayAvailabilities.length > 0) {
        // Encontrar la hora de fin más tardía del día
        const hasRemainingHours = dayAvailabilities.some(a => {
          const [endH, endM] = (a.endTime || '18:00:00').split(':').map(Number);
          const endMinutes = endH * 60 + (endM || 0);
          return endMinutes > currentMinutes + 15; // al menos 15 min de margen
        });
        if (!hasRemainingHours) return false;
      } else {
        // Horario estándar si no hay configuración: 08:00 a 17:00
        if (currentMinutes >= 17 * 60) return false;
      }
    }

    return true;
  };

  // Encuentra la primera fecha futura disponible para atenderse
  const findNextAvailableDate = () => {
    const candidate = new Date();
    for (let i = 0; i < 60; i++) {
      const testDate = new Date();
      testDate.setDate(candidate.getDate() + i);
      testDate.setHours(0, 0, 0, 0);

      if (isDateBookable(testDate)) {
        return testDate;
      }
    }
    return null;
  };

  // Preseleccionar automáticamente el próximo día disponible cuando carga el doctor
  useEffect(() => {
    if (doctor && !selectedDate) {
      const nextDate = findNextAvailableDate();
      if (nextDate) {
        setSelectedDate(nextDate);
        setCurrentMonth(new Date(nextDate.getFullYear(), nextDate.getMonth(), 1));
      }
    }
  }, [doctor]);

  // Fetch available slots when date is selected
  useEffect(() => {
    const fetchSlots = async () => {
      if (!selectedDate || !doctorId) return;

      try {
        setLoadingSlots(true);
        const dateStr = formatLocalDate(selectedDate);
        const targetDoctorId = doctor?.id || doctorId;
        const response = isGuest
          ? { data: await guestBookingService.getSlots(targetDoctorId, dateStr).then((r) => r.data) }
          : await appointmentService.getAvailableSlots(targetDoctorId, dateStr);
        
        // Extraer solo las horas únicas de los slots
        const slots = response.data?.slots || [];
        let uniqueSlots = [...new Set(slots.map(s => s.start))].sort();

        // Si la fecha seleccionada es hoy, filtrar slots que ya hayan pasado de hora
        const todayStr = formatLocalDate(new Date());
        if (dateStr === todayStr) {
          const now = new Date();
          const currentHour = String(now.getHours()).padStart(2, '0');
          const currentMin = String(now.getMinutes()).padStart(2, '0');
          const currentTime = `${currentHour}:${currentMin}`;
          uniqueSlots = uniqueSlots.filter(time => time > currentTime);
        }

        setAvailableSlots(uniqueSlots);
      } catch (err) {
        console.error('Error fetching slots:', err);
        setAvailableSlots([]);
      } finally {
        setLoadingSlots(false);
      }
    };

    fetchSlots();
  }, [selectedDate, doctorId, doctor, isGuest]);

  const generateCalendarDays = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const days = [];
    const startPadding = (firstDay.getDay() + 6) % 7; // semana empieza el lunes

    // Padding for previous month
    for (let i = 0; i < startPadding; i++) {
      days.push({ day: null, disabled: true });
    }

    // Days of current month
    for (let day = 1; day <= lastDay.getDate(); day++) {
      const date = new Date(year, month, day);
      const bookable = isDateBookable(date);

      days.push({
        day,
        date,
        disabled: !bookable,
        isToday: date.toDateString() === today.toDateString(),
        isSelected: selectedDate?.toDateString() === date.toDateString()
      });
    }

    return days;
  };

  const handlePrevMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));
  };

  const handleDateSelect = (date) => {
    setSelectedDate(date);
    setSelectedSlot(null);
  };

  const handleSlotSelect = (slot) => {
    setSelectedSlot(slot);
  };

  const handleBookAppointment = async () => {
    if (!selectedDate || !selectedSlot || !doctorId || !doctor) return;

    // Un visitante sin sesión deja sus datos en el panel lateral antes de enviar la solicitud
    if (isGuest) {
      setGuestDrawerOpen(true);
      return;
    }

    if (bookingLock.current) return;
    bookingLock.current = true;

    try {
      setBookingInProgress(true);

      const targetDoctorProfileId = doctor.id || parseInt(doctorId);
      const targetUserId = doctor.userId || doctor.user?.id || doctor.id;
      const specialtyId = doctor.specialtyId || doctor.specialties?.[0]?.id || doctor.specialty?.id || null;

      const appointmentData = {
        doctorId: targetUserId,
        doctorProfileId: targetDoctorProfileId,
        specialtyId,
        clinicId: doctor.clinicId || doctor.clinic?.id || null,
        locationAddress: doctor.clinicAddress || null,
        appointmentDate: formatLocalDate(selectedDate),
        appointmentTime: selectedSlot,
        reasonForVisit: reason.trim() || 'Consulta general',
        appointmentType: 'first_consultation'
      };

      if (rescheduleId) {
        const response = await appointmentService.reschedule(
          rescheduleId,
          formatLocalDate(selectedDate),
          selectedSlot,
          reason.trim() || 'Reprogramada por el paciente'
        );
        setNewAppointmentId(response.data?.id);
        setBookingSuccess(true);
        toast.success('¡Cita reprogramada con éxito!');
        return;
      }

      const response = await appointmentService.create(appointmentData);
      setNewAppointmentId(response.data?.id);
      if (response.data?.queueInfo) {
        setQueueInfo(response.data.queueInfo);
      }
      setBookingSuccess(true);
      toast.success('¡Solicitud de cita enviada con éxito!');
    } catch (err) {
      console.error('Error booking appointment:', err);
      const errorMsg = err.response?.data?.message || err.message || 'No pudimos agendar tu cita. Intenta de nuevo.';
      toast.error(errorMsg);

      // Si el horario fue tomado, refrescar slots automáticamente
      if (selectedDate) {
        const dateStr = formatLocalDate(selectedDate);
        (isGuest
          ? guestBookingService.getSlots(doctor?.id || doctorId, dateStr)
          : appointmentService.getAvailableSlots(doctor?.id || doctorId, dateStr))
          .then((res) => {
            const slots = res.data?.slots || [];
            const uniqueSlots = [...new Set(slots.map(s => s.start))].sort();
            setAvailableSlots(uniqueSlots);
            if (!uniqueSlots.includes(selectedSlot)) {
              setSelectedSlot(null);
            }
          })
          .catch(() => {});
      }
    } finally {
      bookingLock.current = false;
      setBookingInProgress(false);
    }
  };

  const notAcceptingAppointments = Boolean(doctor) && doctor.isVerified === false;

  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  const dayNames = ['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'];

  // Tras reservar, revisa cada 15 s si el consultorio ya confirmó (QA Nacho 06/12).
  // Solo con sesión: el invitado no puede consultar la cita y sigue por WhatsApp.
  useEffect(() => {
    if (!bookingSuccess || !newAppointmentId || !user || guestResult || confirmedNow) return undefined;
    const check = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await appointmentService.getById(newAppointmentId);
        if (res?.data?.status === 'confirmed') setConfirmedNow(true);
      } catch { /* se reintenta en el próximo ciclo */ }
    };
    const id = setInterval(check, 15000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, [bookingSuccess, newAppointmentId, user, guestResult, confirmedNow]);

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center">
        <Loader className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
        <Navbar />
        <div className="container mx-auto px-4 py-8 text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-800 mb-2">{error}</h2>
          <button
            onClick={() => navigate('/directorio')}
            className="text-primary underline"
          >
            Volver al directorio
          </button>
        </div>
      </div>
    );
  }

  // Médico sin verificar: avisar antes de que el paciente elija fecha, hora y motivo
  if (doctor && doctor.isVerified === false && !bookingSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
        <Navbar />
        <div className="container mx-auto px-4 py-12 text-center max-w-lg">
          <AlertCircle className="w-14 h-14 text-amber-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Este médico aún no recibe citas</h2>
          <p className="text-gray-600 mb-6">Está terminando la verificación de su MPPS. Vuelve pronto o busca otro médico en el directorio.</p>
          <button onClick={() => navigate('/directorio')} className="text-primary underline">
            Ir al directorio
          </button>
        </div>
      </div>
    );
  }

  if (bookingSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
        <Navbar />
        <div className="container mx-auto px-4 py-16">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="max-w-md mx-auto text-center bg-white rounded-2xl shadow-xl p-8 border border-gray-100"
          >
            <div className={`w-20 h-20 ${confirmedNow ? 'bg-emerald-100' : 'bg-amber-100'} rounded-full flex items-center justify-center mx-auto mb-4`}>
              {confirmedNow ? <Check className="w-10 h-10 text-emerald-600" /> : <Clock className="w-10 h-10 text-amber-600" />}
            </div>

            <div className={`inline-block px-3 py-1 border rounded-full text-xs font-semibold uppercase tracking-wider mb-3 ${confirmedNow ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
              {confirmedNow ? '✅ Cita confirmada' : '⏳ Solicitud enviada'}
            </div>

            <h2 className="text-2xl font-bold text-gray-800 mb-2">
              {confirmedNow ? 'Tu cita está confirmada' : 'Tu horario quedó apartado'}
            </h2>
            <p className="text-gray-600 mb-1">
              {doctorTitle(genderOf(doctor))} {doctor?.user?.firstName} {doctor?.user?.lastName}
            </p>
            <p className="text-gray-800 font-semibold mb-3">
              {selectedDate?.toLocaleDateString('es-VE', {
                weekday: 'long',
                day: 'numeric',
                month: 'long'
              })} a las {formatTime12(selectedSlot) || selectedSlot}
            </p>

            {(doctor?.clinicName || doctor?.clinicAddress) && (
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs text-gray-700 text-left mb-4 flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-gray-900">{doctor.clinicName || 'Consultorio Médico'}</p>
                  <p className="text-gray-600">{doctor.clinicAddress || ''} {doctor.city ? `(${doctor.city})` : ''}</p>
                </div>
              </div>
            )}

            {confirmedNow ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-900 text-left mb-6">
              <p className="font-semibold mb-1 flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600" />
                Cita confirmada
              </p>
              <p className="text-emerald-700 text-xs leading-relaxed">El consultorio confirmó tu cita. Te esperamos.</p>
            </div>
            ) : (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-900 text-left mb-6">
              <p className="font-semibold mb-1 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-blue-600" />
                Falta la confirmación del consultorio
              </p>
              <p className="text-blue-700 text-xs leading-relaxed">
                Nadie más puede tomar esta hora. El médico o su asistente confirmará tu cita pronto.{guestResult ? '' : <> Puedes seguir el estado en <strong>Mis Citas</strong>.</>}
              </p>
            </div>
            )}

            {/* Info de Cola Virtual */}
            {/* La posición en cola solo aplica a citas de hoy; en otro día confunde */}
            {queueInfo && selectedDate && formatLocalDate(selectedDate) === new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date()) && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-5 mb-6 border border-blue-200"
              >
                <h3 className="text-sm font-semibold text-blue-800 mb-3 flex items-center justify-center gap-2">
                  <Users className="w-4 h-4" />
                  Tu Posición Estimada en Cola
                </h3>
                <div className="flex justify-center gap-6">
                  <div className="text-center">
                    <div className="text-3xl font-bold text-blue-600">#{queueInfo.position}</div>
                    <div className="text-xs text-blue-700">Tu turno</div>
                  </div>
                  {queueInfo.appointmentsAhead > 0 && (
                    <div className="text-center">
                      <div className="text-3xl font-bold text-indigo-600">{queueInfo.appointmentsAhead}</div>
                      <div className="text-xs text-indigo-700">Antes de ti</div>
                    </div>
                  )}
                  {queueInfo.estimatedWaitMinutes > 0 && (
                    <div className="text-center">
                      <div className="text-3xl font-bold text-purple-600 flex items-center justify-center gap-1">
                        <Timer className="w-5 h-5" />
                        {queueInfo.estimatedWaitMinutes}
                      </div>
                      <div className="text-xs text-purple-700">Min. espera est.</div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {guestResult && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-900 text-left mb-6">
                <p className="font-semibold mb-1">Crea tu cuenta para no perder nada</p>
                <p className="text-xs leading-relaxed text-emerald-800">
                  {guestResult.emailSent
                    ? <>Te enviamos un correo a <strong>{guestResult.email}</strong> con un enlace para elegir tu clave. Así podrás agendar de nuevo, ver tus récipes digitales y no olvidar nada.</>
                    : <>Ya creamos tu cuenta. Para agendar de nuevo, ver tus récipes digitales y no olvidar nada, elige tu clave desde <strong>Olvidé mi clave</strong> con el correo <strong>{guestResult.email}</strong>.</>}
                </p>
              </div>
            )}

            <div className="space-y-3">
              {guestResult ? (
                <button
                  onClick={() => navigate('/forgot-password')}
                  className="w-full bg-primary text-white py-3 rounded-xl font-semibold hover:bg-primary-dark transition shadow-md"
                >
                  Elegir mi clave
                </button>
              ) : (
              <button
                onClick={() => navigate('/paciente/mis-citas')}
                className="w-full bg-primary text-white py-3 rounded-xl font-semibold hover:bg-primary-dark transition shadow-md"
              >
                Ver Mis Citas
              </button>
              )}
              <button
                onClick={() => navigate('/directorio')}
                className="w-full border border-gray-300 text-gray-700 py-3 rounded-xl font-medium hover:bg-gray-50 transition"
              >
                Volver al Directorio
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // El médico aún no publicó horarios: no se piden fechas (no hay nada que reservar)
  if (doctor?.hasSchedule === false) {
    const doctorName = `${doctorTitle(genderOf(doctor))} ${doctor?.user?.firstName || doctor?.firstName || ''} ${doctor?.user?.lastName || doctor?.lastName || ''}`.trim();
    const officeWaUrl = buildWhatsAppUrl(doctor.whatsappNumber, `Hola ${doctorName}, te escribo desde CitaMed.`);
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
        <Navbar />
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-lg p-8 text-center">
            <Clock className="w-14 h-14 text-amber-500 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-gray-800 mb-2">{doctorName}</h1>
            <p className="text-gray-700 font-medium">Este médico todavía no ha publicado sus horarios.</p>
            <p className="text-gray-500 text-sm mt-2">
              {officeWaUrl
                ? 'Puedes escribirle a su consultorio para coordinar tu cita.'
                : 'Vuelve más tarde o busca otro especialista en el directorio.'}
            </p>
            {officeWaUrl && (
              <a
                href={officeWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex w-full items-center justify-center gap-2 bg-green-500 text-white py-3 rounded-xl font-semibold hover:bg-green-600 transition"
              >
                Escribir al consultorio por WhatsApp
              </a>
            )}
            <button onClick={() => navigate('/directorio')} className="mt-4 text-primary underline text-sm">
              Volver al directorio
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <Navbar />

      {isGuest && (
        <GuestBookingDrawer
          open={guestDrawerOpen}
          onClose={() => setGuestDrawerOpen(false)}
          summary={selectedDate && selectedSlot ? `${selectedDate.toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric', month: 'long' })} a las ${formatTime12(selectedSlot) || selectedSlot}` : ''}
          booking={{
            doctorProfileId: doctor?.id || parseInt(doctorId),
            appointmentDate: formatLocalDate(selectedDate),
            appointmentTime: selectedSlot,
            reasonForVisit: reason
          }}
          onBooked={(result) => {
            setGuestResult(result);
            setNewAppointmentId(result.appointment?.id);
            setGuestDrawerOpen(false);
            setBookingSuccess(true);
            toast.success('¡Solicitud de cita enviada con éxito!');
          }}
        />
      )}

      <div className="container mx-auto px-4 py-8">
        {/* Header with Doctor Info */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl shadow-lg p-6 mb-8"
        >
          <button
            onClick={() => navigate(-1)}
            className="flex items-center text-gray-600 hover:text-primary mb-4"
          >
            <ChevronLeft className="w-5 h-5" />
            Volver
          </button>

          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 flex-shrink-0 bg-gradient-to-br from-primary to-primary-dark rounded-full flex items-center justify-center text-white text-2xl font-bold">
              {doctor?.user?.firstName?.[0]}{doctor?.user?.lastName?.[0]}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-800">
                Solicitar Cita con {doctorTitle(genderOf(doctor))} {doctor?.user?.firstName} {doctor?.user?.lastName}
              </h1>
              <p className="text-gray-600">{doctor?.specialty?.name || 'Medicina General'}</p>
              <div className="flex items-center gap-4 mt-2">
                {Number(doctor?.averageRating) > 0 && (
                  <div className="flex items-center text-yellow-500">
                    <Star className="w-4 h-4 fill-current" />
                    <span className="ml-1 text-gray-600">{doctor.averageRating}</span>
                  </div>
                )}
                {doctor?.consultationFee && (
                  <span className="text-green-600 font-medium">
                    ${doctor.consultationFee}
                  </span>
                )}
              </div>
              {(doctor?.clinicName || doctor?.clinicAddress) && (
                <div className="flex items-center gap-2 mt-3 text-sm text-gray-600 bg-gray-50 border border-gray-100 rounded-lg px-3 py-1.5 w-fit">
                  <Building2 className="w-4 h-4 text-primary shrink-0" />
                  <span>
                    <strong className="text-gray-800">{doctor.clinicName || 'Consultorio Médico'}</strong>
                    {doctor.clinicAddress && ` · ${doctor.clinicAddress}`}
                    {doctor.city && ` (${doctor.city})`}
                  </span>
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {/* Banner de Modo Reprogramación */}
        {rescheduleId && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-amber-50 border border-amber-300 text-amber-900 px-5 py-4 rounded-2xl mb-8 flex items-center gap-4 shadow-sm"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
              <Timer className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <h4 className="font-bold text-amber-900">Modo Reprogramación de Cita</h4>
              <p className="text-sm text-amber-800">
                Estás seleccionando un nuevo horario para tu cita previa (#{rescheduleId}). Al confirmar, tu turno anterior se actualizará automáticamente sin duplicarse.
              </p>
            </div>
          </motion.div>
        )}

        {/* Médico sin verificar: se avisa desde el inicio, no al enviar (DEF-04) */}
        {notAcceptingAppointments && (
          <div className="bg-amber-50 border border-amber-300 text-amber-900 px-5 py-4 rounded-2xl mb-8 flex items-center gap-4" role="alert">
            <AlertCircle className="w-6 h-6 text-amber-600 shrink-0" />
            <div>
              <h4 className="font-bold">Este médico aún no recibe citas en CitaMed</h4>
              <p className="text-sm text-amber-800">Estamos verificando su perfil profesional. Vuelve a intentarlo en unos días.</p>
            </div>
          </div>
        )}

        <div className={`grid grid-cols-1 lg:grid-cols-2 gap-8${notAcceptingAppointments ? ' hidden' : ''}`}>
          {/* Calendar */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-white rounded-2xl shadow-lg p-6"
          >
            <h2 className="text-xl font-bold text-gray-800 mb-6 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-primary" />
              Selecciona una Fecha
            </h2>

            {/* Month Navigation */}
            <div className="flex items-center justify-between mb-4">
              <button aria-label="Mes anterior"
                onClick={handlePrevMonth}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-gray-100 rounded-full"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h3 className="text-lg font-semibold">
                {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
              </h3>
              <button aria-label="Mes siguiente"
                onClick={handleNextMonth}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-gray-100 rounded-full"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Day Names */}
            <div className="grid grid-cols-7 gap-1 mb-2">
              {dayNames.map(day => (
                <div key={day} className="text-center text-sm font-medium text-gray-500 py-2">
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Days */}
            <div className="grid grid-cols-7 gap-1">
              {generateCalendarDays().map((item, index) => (
                <button
                  key={index}
                  disabled={item.disabled || !item.day}
                  onClick={() => item.date && handleDateSelect(item.date)}
                  className={`
                    aspect-square min-h-[44px] flex items-center justify-center rounded-lg text-sm transition
                    ${!item.day ? 'invisible' : ''}
                    ${item.disabled ? 'text-gray-300 cursor-not-allowed' : 'hover:bg-primary/10'}
                    ${item.isToday ? 'border-2 border-primary' : ''}
                    ${item.isSelected ? 'bg-primary text-white' : ''}
                  `}
                >
                  {item.day}
                </button>
              ))}
            </div>
          </motion.div>

          {/* Time Slots */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-white rounded-2xl shadow-lg p-6"
          >
            <h2 className="text-xl font-bold text-gray-800 mb-6 flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary" />
              Selecciona una Hora
            </h2>

            {!selectedDate ? (
              <div className="text-center py-12 text-gray-500">
                <Calendar className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                <p>Selecciona una fecha para ver horarios disponibles</p>
              </div>
            ) : loadingSlots ? (
              <div className="flex items-center justify-center py-12">
                <Loader className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : availableSlots.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <AlertCircle className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                <p>No hay horarios disponibles para esta fecha</p>
                <p className="text-sm mt-2">Intenta con otra fecha</p>
              </div>
            ) : (
              <>
                {[['Mañana', availableSlots.filter((s) => s < '12:00')], ['Tarde', availableSlots.filter((s) => s >= '12:00')]]
                  .filter(([, list]) => list.length > 0)
                  .map(([label, list]) => (
                  <div key={label} className="mb-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">{label}</p>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {list.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => handleSlotSelect(slot)}
                          className={`py-2.5 px-1 rounded-lg text-center text-sm font-semibold whitespace-nowrap transition ${
                            selectedSlot === slot ? 'bg-[#0F766E] text-white' : 'bg-gray-100 text-slate-800 hover:bg-teal-50'
                          }`}
                        >
                          {formatTime12(slot) || slot}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {selectedSlot && (
                  <div className="border-t pt-6">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Motivo de la consulta (opcional)
                    </label>
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Describe brevemente el motivo de tu consulta..."
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent resize-none"
                      rows={3}
                    />

                    <button
                      onClick={handleBookAppointment}
                      disabled={bookingInProgress}
                      className="w-full mt-4 bg-[#0F766E] text-white py-4 rounded-xl font-semibold hover:bg-[#0B5F59] transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg"
                    >
                      {bookingInProgress ? (
                        <>
                          <Loader className="w-5 h-5 animate-spin" />
                          Enviando solicitud...
                        </>
                      ) : (
                        <>
                          <Check className="w-5 h-5" />
                          {isGuest
                            ? 'Continuar con mis datos'
                            : `${rescheduleId ? 'Reprogramar al' : 'Confirmar'} ${selectedDate ? selectedDate.toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric' }) : ''} · ${formatTime12(selectedSlot) || selectedSlot}`}
                        </>
                      )}
                    </button>
                    <p className="text-xs text-gray-500 text-center mt-2.5">
                      Tu horario se reservará de inmediato y el consultorio confirmará tu cita.{isGuest ? ' No necesitas cuenta para pedirla.' : ''}
                    </p>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
};

export default AgendarCitaPage;
