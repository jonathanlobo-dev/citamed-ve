/**
 * MisCitasPage - CITAMED.VE
 * M03 - Mis Citas del Paciente
 */

import { useState, useEffect } from 'react';
import { longDayYmd, formatTime12 } from '../../utils/appointmentLabels';
import { buildWhatsAppUrl } from '../../utils/whatsapp';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { displayAddress, realAddress } from '../../utils/clinicAddress';
import {
  Calendar,
  Clock,
  MapPin,
  Building2,
  User,
  CheckCircle,
  XCircle,
  AlertCircle,
  ChevronRight,
  RefreshCw,
  Users,
  Timer,
  CalendarClock,
  MessageCircle,
  Phone,
  Star,
  FileText,
  Navigation,
  Download,
  Share2,
  CreditCard,
  Sparkles
} from 'lucide-react';
import Navbar from '../../components/common/Navbar/Navbar';
import appointmentService from '../../services/appointmentService';
import prescriptionAPI from '../../services/prescriptionService';
import paymentService from '../../services/paymentService';
import PayConsultationDrawer from '../../components/payments/PayConsultationDrawer';
import SideDrawer from '../../components/common/SideDrawer/SideDrawer';
import { shareRecipe, prefetchRecipePdf } from '../../utils/shareRecipe';
import toast from 'react-hot-toast';
import './MisCitasPage.css';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { doctorTitle } from '../../utils/doctorTitle';
import RateConsultationDrawer from '../../components/appointments/RateConsultationDrawer';
import { getMyReviews } from '../../services/reviewsService';

// La posición en la cola solo tiene sentido el día de la cita (QA PAC-UX-005)
const isTodayCaracas = (ymd) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
  return String(ymd || '').split('T')[0] === today;
};

const MisCitasPage = () => {
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all'); // all, upcoming, past, cancelled
  const [recipeLoadingId, setRecipeLoadingId] = useState(null);
  const [recipesByAppointment, setRecipesByAppointment] = useState({});
  const [paymentsByAppointment, setPaymentsByAppointment] = useState({});
  const [cancelTargetId, setCancelTargetId] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [selectedAppointmentForPay, setSelectedAppointmentForPay] = useState(null);
  const [payDrawerOpen, setPayDrawerOpen] = useState(false);
  const [instructionsDrawerDoc, setInstructionsDrawerDoc] = useState(null);
  const [rateAppointment, setRateAppointment] = useState(null);
  const [ratedIds, setRatedIds] = useState(() => new Set());
  // Consultas ya calificadas: el botón Calificar no vuelve a salir
  useEffect(() => {
    getMyReviews({ limit: 50 })
      .then((res) => {
        const list = res?.data?.reviews || [];
        setRatedIds(new Set(list.map((r) => r.appointmentId)));
      })
      .catch(() => {});
  }, []);
  const [loadingInstructionsAptId, setLoadingInstructionsAptId] = useState(null);

  useEffect(() => {
    fetchAppointments();
    fetchMyPayments();
  }, []);

  // Se actualiza sola: cada 30 s y al volver a la pantalla, para ver al momento cuando el médico
  // confirma o llama (QA Nacho 05/12: no cambiaba hasta salir y entrar)
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') fetchAppointments({ silent: true }); };
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchMyPayments = async () => {
    try {
      const res = await paymentService.listMine();
      const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      const map = {};
      list.forEach((p) => {
        const aptId = p.appointmentId || p.appointment?.id;
        if (aptId && !map[aptId]) {
          map[aptId] = p;
        }
      });
      setPaymentsByAppointment(map);
    } catch (err) {
      console.error('Error fetching payments:', err);
    }
  };

  const getPaymentBadge = (appointment) => {
    const fee = Number(appointment.consultationFee);
    const activePayment = paymentsByAppointment[appointment.id];
    const isPaid = appointment.paymentStatus === 'paid' || activePayment?.status === 'approved';

    if (isPaid) {
      return {
        label: 'Pagado',
        color: 'bg-emerald-50 text-emerald-700 border border-emerald-300',
        icon: CheckCircle
      };
    }

    if (activePayment?.status === 'reported') {
      return {
        label: 'En revisión',
        color: 'bg-amber-50 text-amber-700 border border-amber-300',
        icon: Clock
      };
    }

    if (activePayment?.status === 'rejected') {
      const reason = activePayment.reviewNote ? `: ${activePayment.reviewNote}` : '';
      return {
        label: `Rechazado${reason}`,
        color: 'bg-red-50 text-red-700 border border-red-300',
        icon: AlertCircle
      };
    }

    if (['in_progress', 'completed'].includes(appointment.status)) {
      if (fee > 0) {
        return {
          label: 'Por pagar',
          color: 'bg-blue-50 text-blue-700 border border-blue-300',
          icon: CreditCard
        };
      }
      if (fee === 0) {
        return {
          label: 'Sin costo',
          color: 'bg-gray-100 text-gray-600 border border-gray-200',
          icon: CheckCircle
        };
      }
    }

    return null;
  };

  useEffect(() => {
    appointments
      .filter((apt) => apt.status === 'completed' && !(apt.id in recipesByAppointment))
      .forEach((apt) => {
        prescriptionAPI.getByAppointment(apt.id)
          .then((res) => {
            const prescription = (res.data?.data || [])[0] || null;
            setRecipesByAppointment((prev) => ({ ...prev, [apt.id]: prescription }));
            if (prescription) prefetchRecipePdf(prescription.id, prescriptionAPI.downloadPdf);
          })
          .catch(() => setRecipesByAppointment((prev) => ({ ...prev, [apt.id]: null })));
      });
  }, [appointments]);

  const fetchAppointments = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const response = await appointmentService.getMyAppointments({ all: 'true' });
      setAppointments(Array.isArray(response?.data) ? response.data : []);
      fetchMyPayments();
    } catch (err) {
      console.error('Error fetching appointments:', err);
      if (!silent) setError('No pudimos cargar tus citas. Por favor intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const parseAppointmentDateTime = (apt) => {
    if (!apt?.appointmentDate) return new Date(0);
    const datePart = String(apt.appointmentDate).split('T')[0];
    const timePart = apt.appointmentTime || '23:59:59';
    const [y, m, d] = datePart.split('-').map(Number);
    const [h, min, s] = timePart.split(':').map(Number);
    return new Date(y, m - 1, d, h || 0, min || 0, s || 0);
  };

  const getStatusConfig = (status, queueStatus) => {
    // Si la cita fue cancelada o reprogramada, no mostrar estado de cola
    const isInactiveStatus = ['cancelled', 'cancelled_patient', 'cancelled_doctor', 'rescheduled', 'completed', 'no_show'].includes(status);

    if (queueStatus && !isInactiveStatus) {
      const queueConfigs = {
        // 'scheduled' (aún no llega) no se muestra como cola: se ve el estado real (Pendiente / Confirmada)
        waiting: {
          label: 'En Espera',
          color: 'bg-amber-100 text-amber-800 border border-amber-300',
          icon: Clock
        },
        called: {
          label: '📢 ¡Es tu Turno!',
          color: 'bg-green-100 text-green-800 border border-green-400',
          icon: AlertCircle,
          animate: true
        },
        in_consultation: {
          label: 'En consulta',
          color: 'bg-teal-50 text-teal-800 border border-teal-300',
          icon: CheckCircle
        }
      };

      if (queueConfigs[queueStatus]) {
        return queueConfigs[queueStatus];
      }
    }

    const configs = {
      pending: {
        label: 'Pendiente',
        color: 'bg-yellow-50 text-yellow-700 border border-yellow-300',
        icon: Clock
      },
      confirmed: {
        label: 'Confirmada',
        color: 'bg-blue-50 text-blue-700 border border-blue-300',
        icon: CheckCircle
      },
      scheduled: {
        label: 'Programada',
        color: 'bg-teal-50 text-teal-800 border border-teal-300',
        icon: Calendar
      },
      completed: {
        label: 'Consulta finalizada',
        color: 'bg-green-50 text-green-700 border border-green-300',
        icon: CheckCircle
      },
      rescheduled: {
        label: 'Reprogramada',
        color: 'bg-amber-100 text-amber-800 border border-amber-300',
        icon: CalendarClock
      },
      in_progress: {
        label: 'En consulta',
        color: 'bg-teal-50 text-teal-800 border border-teal-300',
        icon: CheckCircle
      },
      cancelled: {
        label: 'Cancelada',
        color: 'bg-red-50 text-red-600 border border-red-300',
        icon: XCircle
      },
      cancelled_patient: {
        label: 'Cancelada por ti',
        color: 'bg-red-50 text-red-600 border border-red-300',
        icon: XCircle
      },
      cancelled_doctor: {
        label: 'Cancelada por el médico',
        color: 'bg-red-50 text-red-600 border border-red-300',
        icon: XCircle
      },
      no_show: {
        label: 'No asististe',
        color: 'bg-orange-50 text-orange-700 border border-orange-300',
        icon: AlertCircle
      }
    };

    return configs[status] || configs.pending;
  };

  const filterAppointments = (appointments, targetFilter = filter) => {
    const now = new Date();

    switch (targetFilter) {
      case 'upcoming':
        return appointments.filter(apt =>
          parseAppointmentDateTime(apt) >= now &&
          !['cancelled', 'cancelled_patient', 'cancelled_doctor', 'completed', 'no_show', 'rescheduled'].includes(apt.status)
        );
      case 'past':
        return appointments.filter(apt =>
          // Una cita reprogramada fue reemplazada por otra: va al historial, no a canceladas (QA PAC-UX-006)
          apt.status === 'completed' || apt.status === 'rescheduled' ||
          (parseAppointmentDateTime(apt) < now && !['cancelled', 'cancelled_patient', 'cancelled_doctor', 'rescheduled'].includes(apt.status))
        );
      case 'cancelled':
        return appointments.filter(apt =>
          ['cancelled', 'cancelled_patient', 'cancelled_doctor'].includes(apt.status)
        );
      default:
        return appointments;
    }
  };

  const handleGoToWaitingRoom = (appointmentId) => {
    navigate(`/sala-espera/${appointmentId}`);
  };

  // Se pide confirmar con un diálogo corto de la app, no con el confirm() del navegador (QA PAC-UX-006)
  const handleCancelAppointment = (appointmentId) => setCancelTargetId(appointmentId);

  const confirmCancelAppointment = async () => {
    const appointmentId = cancelTargetId;
    if (!appointmentId) return;
    setCancelling(true);
    try {
      await appointmentService.cancel(appointmentId, 'Cancelada por el paciente');
      toast.success('Cita cancelada');
      setCancelTargetId(null);
      fetchAppointments();
    } catch (err) {
      console.error('Error cancelling appointment:', err);
      toast.error('No pudimos cancelar la cita. Por favor intenta de nuevo.');
    } finally {
      setCancelling(false);
    }
  };

  const handleDownloadPatientRecipe = async (appointment) => {
    setRecipeLoadingId(appointment.id);
    try {
      const res = await prescriptionAPI.getByAppointment(appointment.id);
      const list = res.data?.data || [];
      if (list.length === 0) {
        toast.error('Esta consulta no tiene récipes médicos emitidos.');
        return;
      }
      const prescription = list[0];

      const pdfRes = await prescriptionAPI.downloadPdf(prescription.id);
      const blob = new Blob([pdfRes.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `recipe-CitaMed-${prescription.id}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error al descargar récipe:', err);
      toast.error('Error al descargar el récipe médico');
    } finally {
      setRecipeLoadingId(null);
    }
  };

  const handleSharePatientRecipe = (appointment) => {
    if (!(appointment.id in recipesByAppointment)) {
      toast('Preparando tu récipe, intenta de nuevo en un momento.');
      return;
    }
    const prescription = recipesByAppointment[appointment.id];
    if (!prescription) {
      toast.error('Esta consulta no tiene récipes médicos emitidos.');
      return;
    }
    const doctor = appointment.doctor || {};
    const doctorName = `${doctorTitle(doctor.gender)} ${doctor.firstName || ''} ${doctor.lastName || ''}`.trim();
    shareRecipe({
      prescriptionId: prescription.id,
      verificationCode: prescription.verificationCode,
      shareKey: prescription.shareKey,
      doctorName: doctorName || 'tu médico',
      date: appointment.appointmentDate || 'reciente',
      isPatientSharing: true
    });
  };

  const handleViewInstructions = async (appointment) => {
    setLoadingInstructionsAptId(appointment.id);
    try {
      const res = await prescriptionAPI.getByAppointment(appointment.id);
      const list = res.data?.data || [];
      // Junta las indicaciones de todos los récipes de la consulta, incluido el adicional (QA Nacho 06/12)
      const texts = list.filter((p) => p.status !== 'voided').map((p) => (p.patientInstructions || p.indications || '').trim()).filter(Boolean);
      if (texts.length === 0) {
        // Sin récipe con indicaciones: abre la consulta, que muestra el plan del médico
        navigate(`/paciente/mi-historia?consulta=${appointment.id}`);
        return;
      }
      setInstructionsDrawerDoc({
        verificationCode: list.filter((p) => p.status !== 'voided').map((p) => p.verificationCode).filter(Boolean).join(', '),
        patientInstructions: texts.join('\n\n'),
      });
    } catch (err) {
      console.error('Error al cargar indicaciones:', err);
      toast.error('No se pudieron cargar las indicaciones');
    } finally {
      setLoadingInstructionsAptId(null);
    }
  };

  const isToday = (dateStr) => {
    if (!dateStr) return false;
    const cleanDateStr = typeof dateStr === 'string' ? dateStr.split('T')[0] : '';
    const todayCaracas = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
    return cleanDateStr === todayCaracas;
  };

  const canEnterWaitingRoom = (appointment) => {
    if (['cancelled', 'cancelled_patient', 'cancelled_doctor', 'rescheduled', 'completed', 'no_show'].includes(appointment.status)) {
      return false;
    }
    // Cita de hoy confirmada o con turno activo
    return isToday(appointment.appointmentDate) && (
      appointment.status === 'confirmed' ||
      ['checked_in', 'waiting', 'called', 'in_consultation'].includes(appointment.queueStatus)
    );
  };

  const filteredAppointments = filterAppointments(appointments);

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />

      <div className="max-w-3xl mx-auto px-5 py-6">
        <h1 className="text-2xl font-extrabold text-[#0B2D4A] mb-4">Mis citas</h1>

        {/* Filtros */}
        <div className="flex flex-wrap gap-2 mb-6">
          {[
            { key: 'all', label: 'Todas', count: appointments.length },
            { key: 'upcoming', label: 'Próximas', count: filterAppointments(appointments, 'upcoming').length },
            { key: 'past', label: 'Pasadas', count: filterAppointments(appointments, 'past').length },
            { key: 'cancelled', label: 'Canceladas', count: filterAppointments(appointments, 'cancelled').length }
          ].map(({ key, label, count }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`min-h-[44px] px-4 py-2 rounded-full text-sm font-medium transition-all flex items-center gap-2 ${
                filter === key
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
              }`}
            >
              <span>{label}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                filter === key ? 'bg-white/25 text-white' : 'bg-gray-100 text-gray-600'
              }`}>
                {count}
              </span>
            </button>
          ))}
          <button
            onClick={fetchAppointments}
            className="ml-auto min-h-[44px] px-4 py-2 rounded-full bg-white text-gray-600 hover:bg-gray-100 flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Actualizar
          </button>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <p className="text-red-800">{error}</p>
            <button
              onClick={fetchAppointments}
              className="mt-2 text-red-600 underline"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && filteredAppointments.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-12"
          >
            <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-600 mb-2">
              No tienes citas {filter !== 'all' ? 'en esta categoria' : ''}
            </h3>
            <p className="text-gray-500 mb-6">
              Busca un medico y agenda tu primera cita
            </p>
            <button
              onClick={() => navigate('/directorio')}
              className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition"
            >
              Buscar médicos
            </button>
          </motion.div>
        )}

        {/* Appointments List */}
        <div className="space-y-4">
          {filteredAppointments.map((appointment, index) => {
            const statusConfig = getStatusConfig(appointment.status, appointment.queueStatus);
            const StatusIcon = statusConfig.icon;
            const todayAppointment = isToday(appointment.appointmentDate);

            return (
              <motion.div
                key={appointment.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className={`bg-white rounded-2xl shadow-sm overflow-hidden ${
                  todayAppointment ? 'ring-2 ring-[#0F766E]' : ''
                }`}
              >
                {todayAppointment && (
                  <div className="bg-[#0F766E] text-white px-5 py-1.5 text-sm font-bold">
                    Cita de hoy
                  </div>
                )}

                <div className="p-5">
                  <div className="flex flex-col gap-3">
                    {/* Doctor Info */}
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-[#0B2D4A] rounded-full flex items-center justify-center text-white font-bold">
                        {appointment.doctor?.firstName?.[0] || 'D'}
                        {appointment.doctor?.lastName?.[0] || 'R'}
                      </div>
                      <div>
                        <h3 className="font-bold text-[#0B2D4A]">
                          {doctorTitle(appointment.doctor?.gender)} {appointment.doctor?.firstName} {appointment.doctor?.lastName}
                        </h3>
                        <p className="text-sm text-slate-500">
                          {appointment.doctorProfile?.specialty?.name || 'Medicina General'}
                        </p>
                      </div>
                    </div>

                    {/* Status Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className={`flex items-center gap-1 px-3 py-1 rounded-full text-sm ${statusConfig.color} ${statusConfig.animate ? 'animate-pulse' : ''}`}>
                        <StatusIcon className="w-4 h-4" />
                        {statusConfig.label}
                      </div>

                      {(() => {
                        const payBadge = getPaymentBadge(appointment);
                        if (!payBadge) return null;
                        const PayBadgeIcon = payBadge.icon;
                        return (
                          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${payBadge.color}`}>
                            <PayBadgeIcon className="w-4 h-4 shrink-0" />
                            <span className="truncate max-w-[220px]" title={payBadge.label}>{payBadge.label}</span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Appointment Details */}
                  <div className="mt-3 space-y-1.5 text-sm text-[#0B2D4A]">
                    <p className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
                      <span className="first-letter:uppercase">{longDayYmd(String(appointment.appointmentDate).slice(0, 10))} · {formatTime12(appointment.appointmentTime)}</span>
                    </p>
                    <p className="flex items-start gap-2 text-slate-600">
                      <MapPin className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      <span className="min-w-0">
                        {appointment.clinic?.commercialName || appointment.clinicLocation?.name || 'Consultorio médico'}, {displayAddress(appointment.clinicLocation?.addressLine1, appointment.locationAddress)}
                        {realAddress(appointment.clinicLocation?.addressLine1) && appointment.clinicLocation?.city && `, ${appointment.clinicLocation.city}`}
                      </span>
                    </p>
                  </div>

                  {/* Queue Position Info */}
                  {appointment.queuePosition && isTodayCaracas(appointment.appointmentDate) && !['cancelled', 'cancelled_patient', 'cancelled_doctor', 'rescheduled', 'completed', 'no_show'].includes(appointment.status) && (
                    <div className="mt-4 flex items-center gap-4 bg-teal-50 rounded-lg px-4 py-3 border border-teal-100">
                      <div className="flex items-center gap-2">
                        <Users className="w-5 h-5 text-teal-700" />
                        <span className="text-sm text-teal-900">
                          <strong>Posición #{appointment.queuePosition}</strong>
                          {appointment.queuePosition === 1 && ' - Primero en la cola'}
                        </span>
                      </div>
                      {appointment.queuePosition > 1 && (
                        <div className="flex items-center gap-2 text-blue-700">
                          <Timer className="w-4 h-4" />
                          <span className="text-sm">
                            {appointment.queuePosition - 1} {appointment.queuePosition - 1 === 1 ? 'persona' : 'personas'} antes de ti
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition">
                    {/* Botón Pagar consulta / Ver mi pago (C1) */}
                    {['in_progress', 'completed'].includes(appointment.status) && Number(appointment.consultationFee) > 0 && (() => {
                      const activePayment = paymentsByAppointment[appointment.id];
                      const isPaid = appointment.paymentStatus === 'paid' || activePayment?.status === 'approved';
                      const isReported = activePayment?.status === 'reported';

                      const btnLabel = isPaid
                        ? 'Ver mi pago'
                        : isReported
                        ? 'Ver mi pago'
                        : 'Pagar consulta';

                      return (
                        <button
                          onClick={() => {
                            setSelectedAppointmentForPay(appointment);
                            setPayDrawerOpen(true);
                          }}
                          className={`flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl transition ${
                            isPaid
                              ? 'border border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 font-bold'
                              : isReported
                              ? 'border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100'
                              : 'bg-[#0F766E] text-white hover:bg-[#0B5F59] font-bold'
                          }`}
                        >
                          <CreditCard className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                          {btnLabel}
                        </button>
                      );
                    })()}

                    {/* Indicador de cita reprogramada */}
                    {appointment.status === 'rescheduled' && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-300 col-span-2 px-3 py-2 rounded-xl font-medium">
                        <CalendarClock className="w-4 h-4 text-amber-600" />
                        Esta cita fue transferida a una nueva fecha y hora
                      </span>
                    )}

                    {/* Botón principal: Sala de Espera para citas confirmadas de hoy */}
                    {canEnterWaitingRoom(appointment) && (
                      <button
                        onClick={() => handleGoToWaitingRoom(appointment.id)}
                        className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl bg-[#0F766E] text-white font-bold hover:bg-[#0B5F59] transition"
                      >
                        <Users className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                        Ir a la sala
                        <ChevronRight className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                      </button>
                    )}

                    {/* Cita de hoy pending: Esperando confirmación del médico */}
                    {isToday(appointment.appointmentDate) && appointment.status === 'pending' && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-300 col-span-2 px-3 py-2 rounded-xl font-medium">
                        <Clock className="w-4 h-4 text-amber-600 animate-pulse" />
                        Esperando confirmación del médico
                      </span>
                    )}

                    {/* Reprogramar cita */}
                    {['pending', 'scheduled', 'confirmed'].includes(appointment.status) && (
                      <button
                        onClick={() => navigate(`/agendar/${appointment.doctorProfile?.id || appointment.doctorProfileId}?reschedule=${appointment.id}`)}
                        className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                      >
                        <CalendarClock className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                        Reprogramar
                      </button>
                    )}

                    {/* Agendar de nuevo con el mismo médico (cancelada o no asistió) */}
                    {(String(appointment.status).startsWith('cancelled') || appointment.status === 'no_show') && (appointment.doctorProfile?.id || appointment.doctorProfileId) && (
                      <button
                        type="button"
                        onClick={() => navigate(`/agendar/${appointment.doctorProfile?.id || appointment.doctorProfileId}`)}
                        className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl bg-[#0F766E] text-white font-bold hover:bg-[#0B5F59] transition"
                      >
                        <CalendarClock className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                        Agendar de nuevo
                      </button>
                    )}

                    {/* Cancelar cita */}
                    {['pending', 'scheduled', 'confirmed'].includes(appointment.status) && (
                      <button
                        onClick={() => handleCancelAppointment(appointment.id)}
                        className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-red-200 bg-white text-red-700 font-bold hover:bg-red-50 transition"
                      >
                        <XCircle className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                        Cancelar
                      </button>
                    )}

                    {/* Contactar al consultorio: solo si el médico publicó su WhatsApp (nunca su teléfono personal) */}
                    {!['cancelled', 'no_show'].includes(appointment.status) && buildWhatsAppUrl(appointment.doctorProfile?.whatsappNumber) && (
                      <a
                        href={buildWhatsAppUrl(appointment.doctorProfile.whatsappNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                      >
                        <MessageCircle className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                        WhatsApp
                      </a>
                    )}

                    {/* Calificar cita completada */}
                    {appointment.status === 'completed' && !appointment.patientRating && !ratedIds.has(appointment.id) && (
                      <button
                        onClick={() => setRateAppointment(appointment)}
                        className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                      >
                        <Star className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                        Calificar consulta
                      </button>
                    )}

                    {/* Descargar récipe médico oficial */}
                    {appointment.status === 'completed' && (
                      <>
                        <button
                          onClick={() => handleViewInstructions(appointment)}
                          disabled={loadingInstructionsAptId === appointment.id}
                          className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                          title="Ver indicaciones del tratamiento para el paciente"
                        >
                          <Sparkles className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                          {loadingInstructionsAptId === appointment.id ? 'Cargando...' : 'Ver indicaciones'}
                        </button>
                        {/* Informe, constancias y récipes de esta consulta (QA Nacho 05/12) */}
                        <button
                          onClick={() => navigate(`/paciente/mi-historia?consulta=${appointment.id}`)}
                          className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                        >
                          <FileText className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                          Ver esta consulta
                        </button>
                        {/* Récipe: solo si el médico lo emitió */}
                        {recipesByAppointment[appointment.id] && (<>
                        <button
                          onClick={() => handleDownloadPatientRecipe(appointment)}
                          disabled={recipeLoadingId === appointment.id}
                          className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                          title="Descargar récipe oficial en PDF"
                        >
                          <Download className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                          {recipeLoadingId === appointment.id ? 'Descargando...' : 'Descargar récipe'}
                        </button>
                        <button
                          onClick={() => handleSharePatientRecipe(appointment)}
                          disabled={recipeLoadingId === appointment.id}
                          className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                          title="Compartir por WhatsApp"
                        >
                          <Share2 className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                          Compartir
                        </button>
                        </>)}
                      </>
                    )}

                    {/* Ver perfil del doctor */}
                    <button
                      onClick={() => navigate(`/doctor/${appointment.doctorProfile?.id || appointment.doctorProfileId}`)}
                      className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                    >
                      <User className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                      Ver médico
                    </button>

                    {/* Cómo llegar - si hay ubicación */}
                    {appointment.locationAddress && (
                      <a
                        href={`https://maps.google.com/?q=${encodeURIComponent(appointment.locationAddress)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition"
                      >
                        <Navigation className="flex items-center justify-center gap-2 min-h-[48px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#0B2D4A] font-bold hover:bg-slate-50 transition" />
                        Cómo llegar
                      </a>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Panel lateral para pagar consulta y reportar pago (C2 y C3) */}
      <ConfirmDialog
        open={!!cancelTargetId}
        title="¿Cancelar esta cita?"
        message="El médico verá la cita como cancelada por ti. Si quieres otra fecha, puedes agendar de nuevo."
        confirmLabel="Sí, cancelar"
        cancelLabel="No, volver"
        danger
        busy={cancelling}
        onConfirm={confirmCancelAppointment}
        onCancel={() => setCancelTargetId(null)}
      />

      <PayConsultationDrawer
        open={payDrawerOpen}
        onClose={() => {
          setPayDrawerOpen(false);
          setSelectedAppointmentForPay(null);
        }}
        appointment={selectedAppointmentForPay}
        onPaymentReported={() => {
          fetchAppointments();
          fetchMyPayments();
        }}
      />

      <RateConsultationDrawer
        appointment={rateAppointment}
        onClose={() => setRateAppointment(null)}
        onRated={(id) => setRatedIds((prev) => new Set(prev).add(id))}
      />

      {/* Panel lateral para ver indicaciones del tratamiento (Bloque D) */}
      <SideDrawer
        open={Boolean(instructionsDrawerDoc)}
        onClose={() => setInstructionsDrawerDoc(null)}
        title="Indicaciones del Tratamiento"
        subtitle={`Récipe #${instructionsDrawerDoc?.verificationCode || ''}`}
        size="md"
      >
        <div className="space-y-4 text-sm text-slate-700 p-1">
          <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-purple-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-purple-900 leading-relaxed">
              Guía de tratamiento preparada por tu médico tratante para ayudarte a cumplir con tu medicación de forma clara y segura.
            </p>
          </div>
          <div className="p-4 bg-white border border-slate-200 rounded-xl whitespace-pre-line leading-relaxed shadow-sm text-slate-800 text-sm">
            {instructionsDrawerDoc?.patientInstructions}
          </div>
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setInstructionsDrawerDoc(null)}
              className="min-h-[44px] px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-lg hover:bg-slate-200 text-xs"
            >
              Cerrar
            </button>
          </div>
        </div>
      </SideDrawer>
    </div>
  );
};

export default MisCitasPage;
