/**
 * DoctorAgendaPage - CITAMED.VE
 * Semana 3 + Semana 4 - Mi agenda
 *
 * Pestaña 1: Citas y Pre-Citas (consultar pacientes, confirmar solicitudes, cancelar turnos)
 * Pestaña 2: Configurar Disponibilidad (días de atención, bloques horarios, duración)
 */

import { confirmar } from '../../components/common/confirmar';
import { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import {
  Calendar, Clock, Plus, X, Save, Loader2, AlertCircle, CheckCircle,
  Users, Check, ChevronLeft, ChevronRight, XCircle, Phone, Mail, Building2,
  CalendarRange, CalendarDays, CalendarClock, FileText, Download, Share2, MessageSquare
} from 'lucide-react';
import ScreenHero from '../../components/common/ScreenHero';
import Navbar from '../../components/common/Navbar/Navbar';
import AssistantDoctorBanner from '../../components/assistant/AssistantDoctorBanner';
import doctorService from '../../services/doctorService';
import appointmentService from '../../services/appointmentService';
import prescriptionAPI from '../../services/prescriptionService';
import publicService from '../../services/publicService';
import { FEATURES } from '../../config/features';
import { SCHEDULE_PARTS, partOfTime } from '../../config/scheduleBlocks';
import { shareRecipe, prefetchRecipePdf } from '../../utils/shareRecipe';
import SideDrawer from '../../components/common/SideDrawer/SideDrawer';
import ReasonDrawer from '../../components/clinical/ReasonDrawer';
import MoveAppointmentDrawer from '../../components/appointments/MoveAppointmentDrawer';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { appointmentStatusLabel, shortTime, ymdToDmy, formatTime12, addDaysYmd, longDayYmd } from '../../utils/appointmentLabels';

// Orden de display: Lunes → Domingo (dayOfWeek: 0=Domingo, 1=Lunes, ..., 6=Sábado)
const DISPLAY_DAYS = [1, 2, 3, 4, 5, 6, 0];

const SLOT_DURATION_OPTIONS = [15, 20, 30, 45, 60];

import { CONSULTATION_TYPE_OPTIONS, typesToValue, valueToTypes } from '../../utils/consultationTypes';
import { doctorTitle } from '../../utils/doctorTitle';

const formatLocalDate = (date) => {
  if (!date) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper para rango semanal (Lunes a Domingo)
const getWeekRange = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const curr = new Date(y, m - 1, d);
  const day = curr.getDay();
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  const monday = new Date(curr);
  monday.setDate(curr.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return [monday, sunday];
};

// Helper para obtener los 7 días de la semana
const getWeekDays = (dateStr) => {
  const [monday] = getWeekRange(dateStr);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
};

// Helper para rango mensual (inicio a fin de mes)
const getMonthRange = (dateStr) => {
  const [y, m] = dateStr.split('-').map(Number);
  const firstDay = new Date(y, m - 1, 1);
  const lastDay = new Date(y, m, 0);
  return [firstDay, lastDay];
};

// Helper para matriz del calendario mensual (35 o 42 celdas)
const getMonthCalendarDays = (dateStr) => {
  const [y, m] = dateStr.split('-').map(Number);
  const firstDayOfMonth = new Date(y, m - 1, 1);
  const lastDayOfMonth = new Date(y, m, 0);

  const firstDayWeekIndex = firstDayOfMonth.getDay();
  const padLeft = firstDayWeekIndex === 0 ? 6 : firstDayWeekIndex - 1; // Lunes = 0

  const calendarDays = [];

  for (let i = padLeft; i > 0; i--) {
    const d = new Date(y, m - 1, 1 - i);
    calendarDays.push({ date: d, isCurrentMonth: false, dateStr: formatLocalDate(d) });
  }

  for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
    const d = new Date(y, m - 1, i);
    calendarDays.push({ date: d, isCurrentMonth: true, dateStr: formatLocalDate(d) });
  }

  const remaining = (7 - (calendarDays.length % 7)) % 7;
  for (let i = 1; i <= remaining; i++) {
    const d = new Date(y, m, i);
    calendarDays.push({ date: d, isCurrentMonth: false, dateStr: formatLocalDate(d) });
  }

  return calendarDays;
};

const buildInitialDays = () =>
  DISPLAY_DAYS.map((dayOfWeek) => ({
    dayOfWeek,
    dayName: doctorService.getDayName(dayOfWeek),
    enabled: false,
    blocks: []
  }));

/**
 * Fila de un día: interruptor atiende/no atiende + bloques horarios
 */
function DayRow({ day, onToggle, onAddBlock, onRemoveBlock, onUpdateBlock }) {
  return (
    <div className={`rounded-lg border p-4 transition-colors
      ${day.enabled ? 'border-primary/30 bg-primary/5' : 'border-gray-200 bg-white'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={day.enabled}
              onChange={onToggle}
              aria-label={`Atiende ${day.dayName}`}
            />
            <div className="w-11 h-6 bg-gray-200 rounded-full
              after:content-[''] after:absolute after:top-0.5 after:left-0.5
              after:bg-white after:rounded-full after:h-5 after:w-5
              after:transition-all after:shadow
              peer-checked:bg-primary peer-checked:after:translate-x-5" />
          </label>
          <span className="font-medium text-gray-800">{day.dayName}</span>
          {!day.enabled && <span className="text-sm text-gray-400">No atiende</span>}
        </div>
        {day.enabled && (
          <div className="flex flex-wrap items-center gap-1.5">
            {SCHEDULE_PARTS.map((part) => {
              const used = day.blocks.some((b) => partOfTime(b.startTime).key === part.key);
              return (
                <button
                  key={part.key}
                  type="button"
                  disabled={used}
                  onClick={() => onAddBlock(part)}
                  className={`flex items-center gap-1 text-sm font-medium px-2.5 py-1 rounded-full border transition-colors
                    ${used
                      ? 'border-gray-200 text-gray-300 cursor-not-allowed'
                      : 'border-primary/40 text-primary hover:bg-primary/10'}`}
                >
                  <Plus className="h-3.5 w-3.5" /> {part.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {day.enabled && (
        <div className="mt-3 space-y-2">
          {day.blocks.length === 0 && (
            <p className="text-sm text-gray-500">
              Sin horario. Elige Mañana, Tarde o Noche para atender este día.
            </p>
          )}
          {day.blocks.map((block, index) => (
            <div key={index} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {/* En el celular la etiqueta va arriba y las horas usan todo el ancho (antes se salían de la tarjeta) */}
              <span className="w-full sm:w-16 text-sm font-medium text-gray-600">{partOfTime(block.startTime).label}</span>
              <div className="flex-1 min-w-0 grid grid-cols-1 min-[480px]:grid-cols-2 gap-2">
                {[['startTime', 'Desde', 'Hora de inicio'], ['endTime', 'Hasta', 'Hora de fin']].map(([field, label, aria]) => (
                  <label key={field} className="flex items-center gap-2 bg-white border border-gray-300 rounded-lg px-3 py-2 min-w-0">
                    <span className="text-xs text-gray-500 w-10 flex-shrink-0">{label}</span>
                    <input
                      type="time"
                      value={block[field]}
                      onChange={(e) => onUpdateBlock(index, field, e.target.value)}
                      className="flex-1 min-w-0 text-sm text-gray-800 bg-transparent focus:outline-none"
                      aria-label={aria}
                    />
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onRemoveBlock(index)}
                className="p-2 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                aria-label="Quitar bloque"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Estado de la cita en la fila compacta (diseño REV1): una palabra, sin emojis. */
const AGENDA_CHIPS = {
  pending: ['Por confirmar', 'bg-amber-100 text-amber-900'],
  confirmed: ['Confirmada', 'bg-[#E6F4F1] text-[#0F766E]'],
  scheduled: ['Confirmada', 'bg-[#E6F4F1] text-[#0F766E]'],
  in_progress: ['En consulta', 'bg-[#E6F4F1] text-[#0F766E]'],
  'in-progress': ['En consulta', 'bg-[#E6F4F1] text-[#0F766E]'],
  in_consultation: ['En consulta', 'bg-[#E6F4F1] text-[#0F766E]'],
  completed: ['Atendida', 'bg-slate-100 text-slate-600'],
  no_show: ['No asistió', 'bg-slate-100 text-slate-600'],
  rescheduled: ['Reprogramada', 'bg-slate-100 text-slate-600'],
};
function AgendaChip({ status }) {
  const [label, cls] = AGENDA_CHIPS[status] || (String(status).startsWith('cancelled') ? ['Cancelada', 'bg-red-50 text-red-700'] : [status, 'bg-slate-100 text-slate-600']);
  return <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${cls}`}>{label}</span>;
}

// Colores de la vista Semana por estado: antes todo lo que no era pendiente, confirmada o
// reprogramada salía como "Cancelada" tachada, también las atendidas (QA 23/11)
const WEEK_STATUS_CLS = {
  pending: 'bg-amber-50 border-amber-300 text-amber-900',
  confirmed: 'bg-green-50 border-green-200 text-green-900',
  in_progress: 'bg-blue-50 border-blue-200 text-blue-900',
  completed: 'bg-teal-50 border-teal-200 text-teal-900',
  no_show: 'bg-gray-50 border-gray-200 text-gray-600',
  rescheduled: 'bg-teal-50 border-teal-200 text-teal-900 opacity-75',
  cancelled: 'bg-gray-50 border-gray-200 text-gray-500 opacity-75 line-through'
};

function DoctorAgendaPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // El servidor solo entrega citas a la asistente con permiso de agenda: si las ve, puede manejarlas
  const canAgenda = user?.role === 'doctor' || user?.role === 'assistant';
  const [sendingWaAptId, setSendingWaAptId] = useState(null);

  const handleSendWhatsApp = async (appointmentId) => {
    try {
      setSendingWaAptId(appointmentId);
      const data = await publicService.getOrCreateConfirmationToken(appointmentId);
      if (data?.waUrl) {
        window.open(data.waUrl, '_blank', 'noopener,noreferrer');
        toast.success('Enlace de WhatsApp generado');
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointmentId ? { ...a, confirmationToken: data.token } : a))
        );
        if (drawerAppointment && drawerAppointment.id === appointmentId) {
          setDrawerAppointment((prev) => ({ ...prev, confirmationToken: data.token }));
        }
      } else {
        toast.error('No se pudo generar el enlace de WhatsApp');
      }
    } catch (err) {
      console.error('Error al generar enlace de WhatsApp:', err);
      toast.error(err?.response?.data?.message || 'Error al generar enlace de WhatsApp');
    } finally {
      setSendingWaAptId(null);
    }
  };

  // Pestaña activa: 'appointments' (citas) o 'availability' (horarios)
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') === 'availability' ? 'availability' : 'appointments');

  // Estado de Disponibilidad
  const [days, setDays] = useState(buildInitialDays);
  const [slotDuration, setSlotDuration] = useState(30);
  const [consultationTypes, setConsultationTypes] = useState(['presencial']);
  const consultationType = typesToValue(consultationTypes);
  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  // Si el horario no cargó, no se muestra el formulario: guardarlo vacío borraría el horario real
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Estado de Citas
  const [selectedDate, setSelectedDate] = useState(() => (
    // Desde un aviso se llega al día de esa cita (?fecha=YYYY-MM-DD)
    /^\d{4}-\d{2}-\d{2}$/.test(searchParams.get('fecha') || '') ? searchParams.get('fecha') : formatLocalDate(new Date())
  ));
  const [appointments, setAppointments] = useState([]);
  const [loadingAppointments, setLoadingAppointments] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  // Cargar disponibilidad semanal
  useEffect(() => {
    const loadAgenda = async () => {
      try {
        setLoadingAvailability(true);
        setLoadError(null);
        const profileRes = await doctorService.getMyProfile();
        const profile = profileRes?.data || profileRes;
        if (!profile || !profile.id) {
          throw new Error('No se pudo identificar el perfil del médico.');
        }

        const activeAvailability = (profile.availability || []).filter((a) => a.isActive !== false);

        setDays(
          DISPLAY_DAYS.map((dayOfWeek) => {
            const daySchedules = activeAvailability.filter((a) => a.dayOfWeek === dayOfWeek);
            const dayName = doctorService.getDayName(dayOfWeek);
            if (daySchedules.length === 0) {
              return { dayOfWeek, dayName, enabled: false, blocks: [] };
            }
            return {
              dayOfWeek,
              dayName,
              enabled: true,
              blocks: daySchedules.map((slot) => ({
                startTime: (slot.startTime || '08:00').substring(0, 5),
                endTime: (slot.endTime || '12:00').substring(0, 5)
              }))
            };
          })
        );

        if (activeAvailability.length > 0) {
          const first = activeAvailability[0];
          if (first.slotDuration) setSlotDuration(first.slotDuration);
          if (first.consultationType) setConsultationTypes(valueToTypes(first.consultationType));
        }
      } catch (err) {
        console.error('Error cargando agenda:', err);
        setLoadError(err.response?.data?.message || 'No pudimos cargar tu horario. Revisa tu conexión e intenta de nuevo.');
      } finally {
        setLoadingAvailability(false);
      }
    };

    loadAgenda();
  }, [reloadKey]);

  // Modo de visualización: 'day' (Día) | 'week' (Semana) | 'month' (Mes)
  const [viewMode, setViewMode] = useState('day');
  const [openAptId, setOpenAptId] = useState(null);
  // Filtro para mostrar/ocultar citas canceladas y reprogramadas
  const [showCancelled, setShowCancelled] = useState(searchParams.get('canceladas') === '1');
  // Si ya estaba en la agenda y toca otro aviso, cambia de día sin recargar
  const linkedDate = searchParams.get('fecha');
  const linkedCancelled = searchParams.get('canceladas') === '1';
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(linkedDate || '')) return;
    setActiveTab('appointments');
    setViewMode('day');
    setSelectedDate(linkedDate);
    if (linkedCancelled) setShowCancelled(true);
  }, [linkedDate, linkedCancelled]);

  // Cargar citas según el modo de vista activo (día, semana o mes)
  const fetchAppointments = async () => {
    try {
      setLoadingAppointments(true);
      let list = [];
      const queryParams = showCancelled ? { includeCancelled: 'true' } : {};

      if (viewMode === 'day') {
        const response = await appointmentService.getDoctorToday({ date: selectedDate, ...queryParams });
        list = response.data || [];
      } else if (viewMode === 'week') {
        const [start, end] = getWeekRange(selectedDate);
        const response = await appointmentService.getDoctorToday({
          startDate: formatLocalDate(start),
          endDate: formatLocalDate(end),
          ...queryParams
        });
        list = response.data || [];

        // Respaldo de compatibilidad: si la búsqueda por rango no devolvió citas
        // (por si el backend en Render aún no termina de desplegar el soporte de rango),
        // consultamos en paralelo los 7 días de la semana activa.
        if (list.length === 0) {
          const weekDaysList = getWeekDays(selectedDate).map((d) => formatLocalDate(d));
          const dailyResponses = await Promise.all(
            weekDaysList.map((d) =>
              appointmentService.getDoctorToday({ date: d, ...queryParams }).catch(() => ({ data: [] }))
            )
          );
          const fallbackList = dailyResponses.flatMap((r) => r.data || []);
          if (fallbackList.length > 0) {
            list = fallbackList;
          }
        }
      } else if (viewMode === 'month') {
        const [start, end] = getMonthRange(selectedDate);
        const response = await appointmentService.getDoctorToday({
          startDate: formatLocalDate(start),
          endDate: formatLocalDate(end),
          ...queryParams
        });
        list = response.data || [];
      }

      setAppointments(list);
      setPendingCount(list.filter((a) => a.status === 'pending').length);
    } catch (err) {
      console.error('Error cargando citas del médico:', err);
      toast.error('No pudimos cargar las citas para este período');
    } finally {
      setLoadingAppointments(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'appointments') {
      fetchAppointments();
    }
  }, [activeTab, selectedDate, viewMode, showCancelled]);

  // Manejo de Aprobación de Pre-Cita
  const handleConfirmAppointment = async (id) => {
    try {
      await appointmentService.confirm(id);
      toast.success('¡Cita confirmada!');
      fetchAppointments();
    } catch (err) {
      console.error('Error confirming appointment:', err);
      toast.error(err.response?.data?.message || 'Error al confirmar la cita');
    }
  };

  // Manejo de Rechazo / Cancelación de Cita: el motivo se pide en un panel (cancelar no cierra el detalle)
  const [cancelAptId, setCancelAptId] = useState(null);
  const handleCancelAppointment = async (reason) => {
    const id = cancelAptId;
    try {
      await appointmentService.cancel(id, reason || 'Cancelada por el consultorio médico');
      toast.success('Cita cancelada y turno liberado');
      setCancelAptId(null);
      // Después de cerrar el panel de motivo: si ambos se cierran a la vez, la página queda sin desplazamiento
      setTimeout(() => setDrawerAppointment((current) => (current?.id === id ? null : current)), 0);
      fetchAppointments();
    } catch (err) {
      console.error('Error cancelling appointment:', err);
      toast.error(err.response?.data?.message || 'Error al cancelar la cita');
    }
  };

  // Mover una cita (médico o asistente): al terminar, la agenda salta al día nuevo con la cita abierta
  const [moveApt, setMoveApt] = useState(null);
  const handleMoved = (created, newDate) => {
    setMoveApt(null);
    setTimeout(() => setDrawerAppointment(null), 0);
    setOpenAptId(created?.id || null);
    if (viewMode === 'day' && selectedDate === newDate) fetchAppointments();
    else { setViewMode('day'); setSelectedDate(newDate); }
  };

  // SideDrawer para detalle de cita y ficha de paciente
  const [drawerAppointment, setDrawerAppointment] = useState(null);

  // Expediente mínimo y alergias del paciente (detalle)
  const [patientHistories, setPatientHistories] = useState({});
  const [expandedHistoryAptId, setExpandedHistoryAptId] = useState(null);
  const [loadingAptHistory, setLoadingAptHistory] = useState({});

  const togglePatientHistoryForApt = async (apt) => {
    if (expandedHistoryAptId === apt.id) {
      setExpandedHistoryAptId(null);
      return;
    }
    setExpandedHistoryAptId(apt.id);
    const pId = apt.patientId || apt.patient?.id;
    if (pId && !patientHistories[pId]) {
      setLoadingAptHistory((prev) => ({ ...prev, [apt.id]: true }));
      try {
        const res = await appointmentService.getPatientHistory(pId);
        setPatientHistories((prev) => ({ ...prev, [pId]: res.data }));
      } catch (err) {
        console.error('Error fetching patient history:', err);
      } finally {
        setLoadingAptHistory((prev) => ({ ...prev, [apt.id]: false }));
      }
    }
  };

  // Cache de récipes por cita en la agenda
  const [appointmentPrescriptions, setAppointmentPrescriptions] = useState({});
  const [loadingPrescriptions, setLoadingPrescriptions] = useState({});

  const fetchPrescriptionsForAppointment = async (appointmentId) => {
    if (appointmentPrescriptions[appointmentId]) return;
    setLoadingPrescriptions((prev) => ({ ...prev, [appointmentId]: true }));
    try {
      const res = await prescriptionAPI.getByAppointment(appointmentId);
      const list = res.data?.data || [];
      setAppointmentPrescriptions((prev) => ({ ...prev, [appointmentId]: list }));
      list.forEach((presc) => prefetchRecipePdf(presc.id, prescriptionAPI.downloadPdf));
    } catch (err) {
      console.error('Error fetching prescriptions:', err);
    } finally {
      setLoadingPrescriptions((prev) => ({ ...prev, [appointmentId]: false }));
    }
  };

  const handleVoidPrescription = async (prescriptionId, appointmentId) => {
    if (!(await confirmar({ titulo: 'Anular récipe', mensaje: '¿Seguro que deseas anular este récipe? Esta acción no se puede deshacer.', aceptar: 'Anular', peligro: true }))) return;
    try {
      await prescriptionAPI.void(prescriptionId);
      toast.success('Récipe anulado');
      const res = await prescriptionAPI.getByAppointment(appointmentId);
      setAppointmentPrescriptions((prev) => ({ ...prev, [appointmentId]: res.data?.data || [] }));
    } catch (err) {
      console.error('Error al anular récipe:', err);
      toast.error('Error al anular el récipe');
    }
  };

  const handleDownloadPrescription = async (prescriptionId) => {
    try {
      const response = await prescriptionAPI.downloadPdf(prescriptionId);
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `recipe-CitaMed-${prescriptionId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error al descargar PDF:', err);
      toast.error('Error al descargar el PDF del récipe');
    }
  };

  const handleSharePrescription = (prescription, apt) => {
    try {
      const patient = apt.patient || {};
      const patientName = `${patient.firstName || ''} ${patient.lastName || ''}`.trim();
      shareRecipe({
        prescriptionId: prescription.id,
        verificationCode: prescription.verificationCode,
        shareKey: prescription.shareKey,
        patientName,
        patientPhone: patient.phone || '',
        doctorName: `${doctorTitle(user?.gender)} ${user?.firstName || ''} ${user?.lastName || ''}`.trim(),
        date: new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date()),
        isPatientSharing: false
      });
    } catch (err) {
      console.error('Error compartiendo récipe:', err);
      toast.error('Error al compartir récipe por WhatsApp');
    }
  };



  const handleMarkNoShow = async (id) => {
    if (!(await confirmar({ mensaje: '¿Marcar al paciente como que no asistió a esta cita?', aceptar: 'Marcar' }))) return;
    try {
      await appointmentService.markNoShow(id);
      toast.success('Cita marcada como no asistió');
      fetchAppointments();
    } catch (err) {
      console.error('Error marking no show:', err);
      toast.error(err.response?.data?.message || 'Error al marcar como no asistió');
    }
  };

  // Navegación de fechas según el modo de visualización activo
  const changeDateByDelta = (delta) => {
    const [year, month, day] = selectedDate.split('-').map(Number);
    const curr = new Date(year, month - 1, day);
    if (viewMode === 'day') {
      curr.setDate(curr.getDate() + delta);
    } else if (viewMode === 'week') {
      curr.setDate(curr.getDate() + (delta * 7));
    } else if (viewMode === 'month') {
      curr.setMonth(curr.getMonth() + delta);
    }
    setSelectedDate(formatLocalDate(curr));
  };

  const setDateToToday = () => {
    setSelectedDate(formatLocalDate(new Date()));
  };

  const getHeaderTitle = () => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (viewMode === 'day') {
      return dt.toLocaleDateString('es-VE', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    } else if (viewMode === 'week') {
      const [start, end] = getWeekRange(selectedDate);
      const startStr = start.toLocaleDateString('es-VE', { day: 'numeric', month: 'short' });
      const endStr = end.toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' });
      return `Semana: ${startStr} – ${endStr}`;
    } else {
      return dt.toLocaleDateString('es-VE', {
        month: 'long',
        year: 'numeric'
      });
    }
  };

  // Métodos de disponibilidad
  const updateDay = (dayOfWeek, updater) => {
    setDays((prevDays) =>
      prevDays.map((day) => (day.dayOfWeek === dayOfWeek ? updater(day) : day))
    );
    setSuccess(null);
  };

  const handleToggle = (dayOfWeek) => {
    updateDay(dayOfWeek, (day) => ({
      ...day,
      enabled: !day.enabled,
      blocks: !day.enabled && day.blocks.length === 0
        ? [{ startTime: '08:00', endTime: '12:00' }]
        : day.blocks
    }));
  };

  const handleAddBlock = (dayOfWeek, part) => {
    updateDay(dayOfWeek, (day) => ({
      ...day,
      blocks: [...day.blocks, { startTime: part.startTime, endTime: part.endTime }]
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
    }));
  };

  const handleRemoveBlock = (dayOfWeek, blockIndex) => {
    updateDay(dayOfWeek, (day) => ({
      ...day,
      blocks: day.blocks.filter((_, i) => i !== blockIndex)
    }));
  };

  const handleUpdateBlock = (dayOfWeek, blockIndex, field, value) => {
    updateDay(dayOfWeek, (day) => ({
      ...day,
      blocks: day.blocks.map((b, i) => (i === blockIndex ? { ...b, [field]: value } : b))
    }));
  };

  const buildSchedules = () => {
    const schedules = [];

    for (const day of days) {
      if (!day.enabled) continue;

      for (const block of day.blocks) {
        if (!block.startTime || !block.endTime) {
          throw new Error(`Completa las horas de todos los bloques de ${day.dayName}`);
        }
        if (block.endTime <= block.startTime) {
          throw new Error(`La hora de fin debe ser mayor a la de inicio en ${day.dayName}`);
        }
        schedules.push({
          dayOfWeek: day.dayOfWeek,
          startTime: block.startTime,
          endTime: block.endTime,
          slotDuration: parseInt(slotDuration, 10),
          consultationType
        });
      }

      const sorted = [...day.blocks].sort((a, b) =>
        (a.startTime || '').localeCompare(b.startTime || '')
      );
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].startTime < sorted[i - 1].endTime) {
          throw new Error(`Los bloques de ${day.dayName} se solapan. Ajusta las horas.`);
        }
      }
    }

    if (schedules.length === 0) {
      throw new Error('Activa al menos un día y agrega un bloque de horario antes de guardar.');
    }

    return schedules;
  };

  const handleSaveAvailability = async () => {
    if (loadError) return;
    setError(null);
    setSuccess(null);

    let schedules;
    try {
      schedules = buildSchedules();
    } catch (validationError) {
      setError(validationError.message);
      return;
    }

    setSaving(true);
    try {
      const response = await doctorService.setAvailability(schedules);
      if (response.success) {
        setSuccess(response.message || 'Disponibilidad guardada');
        toast.success('Disponibilidad guardada');
      } else {
        setError(response.message || 'Error al guardar la disponibilidad');
      }
    } catch (err) {
      console.error('Error guardando agenda:', err);
      setError(err.response?.data?.message || 'Error al guardar la disponibilidad. Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
  const activeCount = appointments.filter((a) => !String(a.status).startsWith('cancelled') && a.status !== 'rescheduled').length;
  const headlineCount = viewMode === 'day' && selectedDate === todayStr
    ? (activeCount === 0 ? 'Hoy no tienes citas' : `Hoy tienes ${activeCount === 1 ? '1 cita' : `${activeCount} citas`}`)
    : (activeCount === 0 ? 'Sin citas' : activeCount === 1 ? '1 cita' : `${activeCount} citas`);

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />
      <AssistantDoctorBanner />

      {/* Franja azul (diseño REV1 de Nacho, pantalla 21) */}
      <ScreenHero
        eyebrow="Mi agenda"
        title={activeTab === 'availability' ? 'Horarios de atención' : headlineCount}
        subtitle={activeTab === 'availability' ? 'Los pacientes solo agendan en los horarios que publiques.' : viewMode === 'day' ? (longDayYmd(selectedDate).charAt(0).toUpperCase() + longDayYmd(selectedDate).slice(1)) : getHeaderTitle()}
        right={user?.role !== 'assistant' ? (
          <button type="button" onClick={() => setActiveTab(activeTab === 'availability' ? 'appointments' : 'availability')} className="text-sm font-semibold text-white/80 hover:text-white underline-offset-2 hover:underline">
            {activeTab === 'availability' ? 'Ver mis citas' : 'Horarios'}
          </button>
        ) : null}
      >
        {activeTab === 'appointments' && pendingCount > 0 && (
          <p className="mt-2 inline-flex rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">
            {pendingCount === 1 ? '1 solicitud por confirmar' : `${pendingCount} solicitudes por confirmar`}
          </p>
        )}
        {activeTab === 'appointments' && (
          <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-white/10 p-1">
            {[['day', 'Día'], ['week', 'Semana'], ['month', 'Mes']].map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-lg py-2 text-sm font-bold transition ${viewMode === mode ? 'bg-white text-[#0B2D4A]' : 'text-white/85 hover:text-white'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </ScreenHero>

      <div className="mx-auto px-5 py-5 max-w-3xl">
        {/* CONTENIDO PESTAÑA 1: CITAS PROGRAMADAS */}
        {activeTab === 'appointments' && (
          <div className="space-y-6">
            {/* Barra de Control de Vistas y Fecha */}
            <div className="bg-white rounded-2xl shadow-sm p-3 space-y-3">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                {/* Botón de acceso rápido a fecha actual y filtro */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={setDateToToday}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100 transition"
                  >
                    {viewMode === 'day' ? 'Hoy' : viewMode === 'week' ? 'Esta semana' : 'Este mes'}
                  </button>
                  {viewMode === 'day' && (
                    <span className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => setSelectedDate(addDaysYmd(selectedDate, -1))} className="w-8 h-8 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100" aria-label="Día anterior">‹</button>
                      <span className="px-2 text-sm font-semibold text-gray-800 first-letter:uppercase min-w-[150px] text-center">{longDayYmd(selectedDate)}</span>
                      <button type="button" onClick={() => setSelectedDate(addDaysYmd(selectedDate, 1))} className="w-8 h-8 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100" aria-label="Día siguiente">›</button>
                    </span>
                  )}
                  <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none bg-gray-50 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 transition ml-auto sm:ml-0">
                    <input
                      type="checkbox"
                      checked={showCancelled}
                      onChange={(e) => setShowCancelled(e.target.checked)}
                      className="rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <span>Ver canceladas / reprogramadas</span>
                  </label>
                </div>
              </div>

              {/* Navegación temporal (< Titulo >) */}
              <div className={`flex items-center justify-between pt-2 border-t border-gray-100${viewMode === 'day' ? ' hidden' : ''}`}>
                <button aria-label="Anterior"
                  type="button"
                  onClick={() => changeDateByDelta(-1)}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
                  title="Anterior"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="text-center">
                  <h3 className="font-bold text-gray-800 text-base sm:text-lg first-letter:uppercase">
                    {getHeaderTitle()}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {appointments.length} cita{appointments.length !== 1 ? 's' : ''} {showCancelled ? '(incluyendo historial)' : (appointments.length !== 1 ? 'activas en este período' : 'activa en este período')}
                  </p>
                </div>
                <button aria-label="Siguiente"
                  type="button"
                  onClick={() => changeDateByDelta(1)}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
                  title="Siguiente"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Spinner de Carga */}
            {loadingAppointments && (
              <div className="bg-white rounded-xl shadow-sm p-12 text-center border border-gray-200">
                <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto mb-2" />
                <p className="text-gray-500 text-sm">Cargando citas de la agenda...</p>
              </div>
            )}

            {/* VISTA 1: DÍA (DETALLADA) */}
            {!loadingAppointments && viewMode === 'day' && (
              <>
                {appointments.length === 0 ? (
                  <div className="bg-white rounded-xl shadow-sm p-12 text-center border border-gray-200">
                    <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-800 mb-1">
                      Sin citas para este día
                    </h3>
                    <p className="text-gray-500 text-sm max-w-md mx-auto mb-4">
                      No hay pacientes agendados ni solicitudes pendientes para esta fecha.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('availability')}
                      className="text-primary hover:underline text-sm font-semibold inline-flex items-center gap-1"
                    >
                      Ver disponibilidad configurada →
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {appointments.map((apt) => {
                      const todayCaracasStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
                      const aptDateStr = typeof apt.appointmentDate === 'string'
                        ? apt.appointmentDate.split('T')[0]
                        : '';
                      const isAptToday = aptDateStr === todayCaracasStr;
                      const isPending = apt.status === 'pending';
                      const isConfirmed = apt.status === 'confirmed';
                      const isInProgress = apt.status === 'in-progress' || apt.status === 'in_consultation';
                      const isCompleted = apt.status === 'completed';
                      const isCancelled = apt.status.startsWith('cancelled');
                      const isRescheduled = apt.status === 'rescheduled';

                      return (
                        <div
                          key={apt.id}
                          className={`bg-white rounded-2xl px-4 py-3 shadow-sm transition-all ${isCancelled || isRescheduled ? 'opacity-70' : ''} ${openAptId === apt.id ? 'ring-2 ring-[#0F766E]/40' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenAptId(openAptId === apt.id ? null : apt.id)}
                            aria-expanded={openAptId === apt.id}
                            className="w-full flex items-center gap-4 text-left"
                          >
                            <span className="w-14 shrink-0 text-lg font-extrabold leading-tight text-[#0B2D4A]">
                              {formatTime12(apt.appointmentTime).split(' ')[0]}<br />{formatTime12(apt.appointmentTime).split(' ')[1]}
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block font-bold text-[#0B2D4A] truncate">{apt.patient?.firstName} {apt.patient?.lastName ? `${apt.patient.lastName[0]}.` : ''}</span>
                              <span className="block text-sm text-slate-500 truncate">{apt.reasonForVisit || 'Consulta general'}</span>
                            </span>
                            <AgendaChip status={apt.status} />
                          </button>
                          {openAptId === apt.id && (
                          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col gap-3">
                            <div>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                  {apt.confirmedVia === 'whatsapp' && (
                                    <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full text-xs font-semibold flex items-center gap-1">
                                      <MessageSquare className="w-3 h-3 text-emerald-600" />
                                      WhatsApp
                                    </span>
                                  )}
                                </div>
                                <p className="text-gray-600 text-sm mb-2">
                                  <span className="font-medium text-gray-700">Motivo:</span> {apt.reasonForVisit || 'Consulta general'}
                                </p>
                                <div className="flex items-center gap-4 text-xs text-gray-500 flex-wrap">
                                  {(apt.clinic || apt.clinicLocation || apt.locationAddress) && (
                                    <span className="flex items-center gap-1 text-teal-700 font-medium bg-teal-50 px-2 py-0.5 rounded">
                                      <Building2 className="w-3.5 h-3.5 text-teal-600" />
                                      <span>{apt.clinic?.commercialName || apt.clinicLocation?.name || 'Consultorio Principal'}{apt.clinicLocation?.city ? ` · ${apt.clinicLocation.city}` : ''}</span>
                                    </span>
                                  )}
                                  {apt.patient?.phone && (
                                    <span className="flex items-center gap-1">
                                      <Phone className="w-3.5 h-3.5 text-gray-400" />
                                      {apt.patient.phone}
                                    </span>
                                  )}
                                  {apt.patient?.email && !/@sin-correo.citamed.ve$/i.test(apt.patient.email) && (
                                    <span className="flex items-center gap-1">
                                      <Mail className="w-3.5 h-3.5 text-gray-400" />
                                      {apt.patient.email}
                                    </span>
                                  )}
                                </div>

                                {/* Detalle de notas médicas, diagnóstico y récipes si la cita está completada */}
                                {isCompleted && user?.role !== 'assistant' && (
                                  <div className="mt-2.5 p-3 bg-teal-50/60 rounded-lg border border-teal-100 text-xs text-gray-700 space-y-2">
                                    {apt.diagnosis && (
                                      <div>
                                        <span className="font-semibold text-teal-900">Diagnóstico:</span> {apt.diagnosis}
                                      </div>
                                    )}
                                    {apt.doctorNotes && (
                                      <div>
                                        <span className="font-semibold text-teal-900">Notas clínicas:</span> {apt.doctorNotes}
                                      </div>
                                    )}

                                    {/* Récipes médicos asociados */}
                                    <div className="pt-2 border-t border-teal-200/60">
                                      <div className="flex items-center justify-between">
                                        <span className="font-semibold text-teal-900 flex items-center gap-1">
                                          <FileText className="w-3.5 h-3.5" />
                                          Récipes médicos
                                        </span>
                                        {!appointmentPrescriptions[apt.id] && (
                                          <button
                                            type="button"
                                            onClick={() => fetchPrescriptionsForAppointment(apt.id)}
                                            className="text-primary hover:underline font-medium text-xs"
                                          >
                                            {loadingPrescriptions[apt.id] ? 'Cargando...' : 'Ver récipes'}
                                          </button>
                                        )}
                                      </div>

                                      {appointmentPrescriptions[apt.id] && (
                                        <div className="mt-2 space-y-1.5">
                                          {appointmentPrescriptions[apt.id].length === 0 ? (
                                            <p className="text-gray-500 italic">No se emitieron récipes para esta consulta.</p>
                                          ) : (
                                            appointmentPrescriptions[apt.id].map((presc) => (
                                              <div key={presc.id} className="p-2 bg-white rounded border border-teal-100 flex items-center justify-between gap-2">
                                                <div>
                                                  <div className="flex items-center gap-2">
                                                    <span className="font-mono font-bold text-teal-700">{presc.verificationCode}</span>
                                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${presc.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                                      {presc.status === 'active' ? 'Activo' : 'Anulado'}
                                                    </span>
                                                  </div>
                                                  <span className="text-[11px] text-gray-500 block truncate max-w-xs">
                                                    {presc.items?.map((i) => i.medication).join(', ')}
                                                  </span>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                  <button
                                                    type="button"
                                                    onClick={() => handleDownloadPrescription(presc.id)}
                                                    className="p-1 text-teal-700 hover:bg-teal-50 rounded"
                                                    title="Descargar PDF"
                                                  >
                                                    <Download className="w-4 h-4" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleSharePrescription(presc, apt)}
                                                    className="p-1 text-green-600 hover:bg-green-50 rounded"
                                                    title="Enviar por WhatsApp"
                                                  >
                                                    <Share2 className="w-4 h-4" />
                                                  </button>
                                                  {presc.status === 'active' && (
                                                    <button
                                                      type="button"
                                                      onClick={() => handleVoidPrescription(presc.id, apt.id)}
                                                      className="text-[11px] text-red-600 hover:underline ml-1"
                                                    >
                                                      Anular
                                                    </button>
                                                  )}
                                                </div>
                                              </div>
                                            ))
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* Sección Expediente / Consultas anteriores con este paciente */}
                                {user?.role !== 'assistant' && (
                                  <div className="mt-2.5 pt-2 border-t border-gray-100">
                                    <button
                                      type="button"
                                      onClick={() => togglePatientHistoryForApt(apt)}
                                      className="text-xs text-primary hover:text-primary/80 font-semibold flex items-center gap-1.5"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>Consultas anteriores con este paciente</span>
                                      <span className="text-[10px] text-gray-500">
                                        {expandedHistoryAptId === apt.id ? '▲ Ocultar' : '▼ Ver'}
                                      </span>
                                    </button>

                                    {expandedHistoryAptId === apt.id && (
                                      <div className="mt-2 p-3 bg-gray-50 rounded-lg border border-gray-200 text-xs space-y-2">
                                        {loadingAptHistory[apt.id] ? (
                                          <p className="text-gray-500 text-center py-1">Cargando consultas anteriores...</p>
                                        ) : (() => {
                                          const hist = patientHistories[apt.patientId || apt.patient?.id];
                                          if (!hist) return <p className="text-gray-400 italic">No se pudo cargar el historial.</p>;

                                          return (
                                            <>
                                              {hist.allergies?.length > 0 && (
                                                <div className="p-2 bg-red-50 border border-red-200 rounded text-red-800">
                                                  <strong>⚠️ Alergias del paciente:</strong>{' '}
                                                  {hist.allergies.map((a) => `${a.allergen}${a.severity ? ` (${a.severity})` : ''}`).join(', ')}
                                                </div>
                                              )}
                                              {hist.history?.length === 0 ? (
                                                <p className="text-gray-500 italic">Primera consulta con este paciente</p>
                                              ) : (
                                                <div className="space-y-2">
                                                  {hist.history.map((past) => (
                                                    <div key={past.id} className="p-2 bg-white rounded border border-gray-200 space-y-1">
                                                      <div className="flex items-center justify-between font-bold text-gray-800">
                                                        <span>{ymdToDmy(past.appointmentDate)} · {shortTime(past.appointmentTime)}</span>
                                                        <span className="text-gray-500 font-normal italic">{past.reasonForVisit || 'Consulta general'}</span>
                                                      </div>
                                                      {past.diagnosis && (
                                                        <div className="text-gray-700">
                                                          <span className="font-semibold text-teal-800">Diagnóstico:</span> {past.diagnosis}
                                                        </div>
                                                      )}
                                                      {past.doctorNotes && (
                                                        <div className="text-gray-700">
                                                          <span className="font-semibold text-teal-800">Notas:</span> {past.doctorNotes}
                                                        </div>
                                                      )}
                                                      {past.prescriptions?.length > 0 && (
                                                        <div className="pt-1 border-t border-gray-100 flex items-center justify-between gap-1 flex-wrap">
                                                          <span className="font-semibold text-teal-800">Récipes:</span>
                                                          <div className="flex items-center gap-1.5 flex-wrap">
                                                            {past.prescriptions.map((p) => (
                                                              <div key={p.id} className="flex items-center gap-1 bg-teal-50 px-2 py-0.5 rounded text-[11px]">
                                                                <span className="font-mono text-teal-700">{p.verificationCode}</span>
                                                                <button
                                                                  type="button"
                                                                  onClick={() => handleDownloadPrescription(p.id)}
                                                                  className="text-teal-700 hover:underline font-bold"
                                                                >
                                                                  PDF
                                                                </button>
                                                              </div>
                                                            ))}
                                                          </div>
                                                        </div>
                                                      )}
                                                    </div>
                                                  ))}
                                                </div>
                                              )}
                                            </>
                                          );
                                        })()}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Botones de acción */}
                            <div className="flex items-center gap-2 flex-wrap">
                              {isPending && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmAppointment(apt.id)}
                                    className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold rounded-lg shadow transition flex items-center gap-1.5"
                                  >
                                    <Check className="w-4 h-4" />
                                    Aceptar cita
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCancelAptId(apt.id)}
                                    className="px-3 py-2 border border-red-200 text-red-600 hover:bg-red-50 text-sm font-medium rounded-lg transition flex items-center gap-1"
                                  >
                                    <X className="w-4 h-4" />
                                    Rechazar
                                  </button>
                                </>
                              )}
                              {(isConfirmed || isInProgress) && (
                                <>
                                  {user?.role !== 'assistant' && (
                                    <>
                                      {isAptToday && (
                                        <button
                                          type="button"
                                          onClick={() => navigate(`/medico/consulta/${apt.id}`)}
                                          className="px-3.5 py-2 bg-primary text-white hover:bg-primary/90 text-sm font-semibold rounded-lg shadow transition flex items-center gap-1.5"
                                          title="Atender en el Espacio Clínico"
                                        >
                                          <Users className="w-4 h-4" />
                                          Atender
                                        </button>
                                      )}
                                      {!isAptToday && (
                                        <button
                                          type="button"
                                          onClick={() => navigate(`/medico/consulta/${apt.id}`)}
                                          className="px-3 py-2 bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 text-sm font-semibold rounded-lg transition flex items-center gap-1.5"
                                          title="Completar consulta en el Espacio Clínico"
                                        >
                                          <CheckCircle className="w-4 h-4" />
                                          Completar
                                        </button>
                                      )}
                                    </>
                                  )}
                                  {isConfirmed && aptDateStr <= todayCaracasStr && <button
                                    type="button"
                                    onClick={() => handleMarkNoShow(apt.id)}
                                    className="px-3 py-2 border border-amber-300 text-amber-700 hover:bg-amber-50 text-sm font-medium rounded-lg transition flex items-center gap-1"
                                    title="Marcar paciente como no asistió"
                                  >
                                    No asistió
                                  </button>}
                                  <button
                                    type="button"
                                    onClick={() => setCancelAptId(apt.id)}
                                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                                    title="Cancelar cita"
                                  >
                                    <XCircle className="w-5 h-5" />
                                  </button>
                                </>
                              )}
                              {canAgenda && (isPending || isConfirmed) && (
                                <button
                                  type="button"
                                  onClick={() => setMoveApt(apt)}
                                  className="px-3 py-2 border border-gray-200 text-gray-700 hover:bg-gray-50 text-sm font-medium rounded-lg transition flex items-center gap-1.5"
                                >
                                  <CalendarClock className="w-4 h-4" />
                                  Mover
                                </button>
                              )}
                              {FEATURES.waConfirm && canAgenda && (isPending || isConfirmed) && (
                                <button
                                  type="button"
                                  onClick={() => handleSendWhatsApp(apt.id)}
                                  disabled={sendingWaAptId === apt.id}
                                  className="px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-sm font-semibold rounded-lg transition flex items-center gap-1.5"
                                  title="Enviar confirmación por WhatsApp"
                                >
                                  {sendingWaAptId === apt.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                                  ) : (
                                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                                  )}
                                  WhatsApp
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDrawerAppointment(apt)}
                                className="px-3 py-2 border border-gray-200 text-gray-700 hover:bg-gray-50 text-sm font-medium rounded-lg transition flex items-center gap-1.5"
                                title="Ver detalles de la cita"
                              >
                                <FileText className="w-4 h-4 text-gray-500" />
                                Detalle
                              </button>
                            </div>
                          </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* VISTA 2: SEMANA (7 COLUMNAS) */}
            {!loadingAppointments && viewMode === 'week' && (
              <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                {getWeekDays(selectedDate).map((dayDate) => {
                  const dateStr = formatLocalDate(dayDate);
                  const dayApts = appointments.filter((a) => a.appointmentDate === dateStr);
                  const isToday = dateStr === formatLocalDate(new Date());
                  const dayName = dayDate.toLocaleDateString('es-VE', { weekday: 'short' });
                  const dayNum = dayDate.getDate();

                  return (
                    <div
                      key={dateStr}
                      className={`bg-white rounded-xl border p-3 flex flex-col transition-all min-h-[260px] ${
                        isToday ? 'border-primary/60 ring-1 ring-primary/20 shadow-sm' : 'border-gray-200'
                      }`}
                    >
                      {/* Header de Columna de Día */}
                      <div
                        onClick={() => {
                          setSelectedDate(dateStr);
                          setViewMode('day');
                        }}
                        className="flex items-center justify-between border-b pb-2 mb-2 cursor-pointer hover:opacity-80 transition"
                        title="Clic para ver detalle de este día"
                      >
                        <div>
                          <span className="text-xs font-bold uppercase text-gray-500 block">
                            {dayName}
                          </span>
                          <span className={`text-lg font-black ${isToday ? 'text-primary' : 'text-gray-800'}`}>
                            {dayNum}
                          </span>
                        </div>
                        {dayApts.length > 0 && (
                          <span className="bg-primary/10 text-primary text-xs font-bold px-2 py-0.5 rounded-full">
                            {dayApts.length}
                          </span>
                        )}
                      </div>

                      {/* Lista de citas de este día */}
                      <div className="flex-1 space-y-2 overflow-y-auto max-h-[320px]">
                        {dayApts.length === 0 ? (
                          <p className="text-xs text-gray-400 text-center py-8">Sin citas</p>
                        ) : (
                          dayApts.map((apt) => (
                            <div
                              key={apt.id}
                              onClick={() => setDrawerAppointment(apt)}
                              className={`p-2 rounded-lg border text-xs cursor-pointer transition hover:scale-[1.02] ${WEEK_STATUS_CLS[apt.status] || WEEK_STATUS_CLS.cancelled}`}
                            >
                              <div className="font-bold mb-1">
                                <span className="block">{shortTime(apt.appointmentTime)}</span>
                                <span className="block text-[10px] truncate">
                                  {appointmentStatusLabel(apt.status)}
                                </span>
                              </div>
                              <p className="font-semibold truncate">
                                {apt.patient?.firstName} {apt.patient?.lastName}
                              </p>
                              {apt.clinic?.commercialName && (
                                <p className="text-[10px] text-gray-500 truncate mt-0.5">
                                  {apt.clinic.commercialName}
                                </p>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* VISTA 3: MES (CUADRÍCULA CALENDARIO) */}
            {!loadingAppointments && viewMode === 'month' && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                {/* Cabecera días de semana */}
                <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs uppercase text-gray-500 mb-2 py-2 border-b">
                  <span>Lun</span>
                  <span>Mar</span>
                  <span>Mié</span>
                  <span>Jue</span>
                  <span>Vie</span>
                  <span>Sáb</span>
                  <span>Dom</span>
                </div>

                {/* Cuadrícula de 35 o 42 celdas */}
                <div className="grid grid-cols-7 gap-1">
                  {getMonthCalendarDays(selectedDate).map((cell, idx) => {
                    const dayApts = appointments.filter((a) => a.appointmentDate === cell.dateStr);
                    const isToday = cell.dateStr === formatLocalDate(new Date());
                    const pendingCountInDay = dayApts.filter((a) => a.status === 'pending').length;

                    return (
                      <div
                        key={cell.dateStr + idx}
                        onClick={() => {
                          setSelectedDate(cell.dateStr);
                          setViewMode('day');
                        }}
                        className={`min-h-[85px] sm:min-h-[105px] p-1.5 sm:p-2 rounded-lg border transition cursor-pointer flex flex-col justify-between hover:border-primary/60 hover:bg-primary/5 ${
                          !cell.isCurrentMonth
                            ? 'bg-gray-50/50 border-gray-100 text-gray-300 opacity-50'
                            : isToday
                            ? 'bg-blue-50/50 border-primary/50'
                            : 'bg-white border-gray-200 text-gray-700'
                        }`}
                        title="Clic para ver detalle de este día"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-semibold rounded-full w-5 h-5 flex items-center justify-center ${
                              isToday ? 'bg-primary text-white font-bold' : ''
                            }`}
                          >
                            {cell.date.getDate()}
                          </span>
                          {pendingCountInDay > 0 && (
                            <span
                              className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"
                              title={`${pendingCountInDay} ${pendingCountInDay === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}`}
                            />
                          )}
                        </div>

                        {dayApts.length > 0 && (
                          <span
                            className="sm:hidden self-center mb-1 min-w-5 h-5 px-1 rounded-full bg-[#0F766E] text-white text-[11px] font-bold flex items-center justify-center"
                            aria-label={dayApts.length === 1 ? '1 cita' : `${dayApts.length} citas`}
                          >
                            {dayApts.length}
                          </span>
                        )}
                        <div className="hidden sm:block space-y-1 mt-1 overflow-hidden">
                          {dayApts.slice(0, 2).map((apt) => (
                            <div
                              key={apt.id}
                              className={`text-[10px] px-1.5 py-0.5 rounded truncate font-medium ${
                                apt.status === 'pending'
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : apt.status === 'rescheduled'
                                  ? 'bg-teal-100 text-teal-800 border border-teal-200 line-through opacity-70'
                                  : apt.status.startsWith('cancelled')
                                  ? 'bg-gray-100 text-gray-500 border border-gray-200 line-through opacity-70'
                                  : 'bg-green-100 text-green-800 border border-green-200'
                              }`}
                            >
                              {shortTime(apt.appointmentTime)} {apt.patient?.firstName || 'Cita'}
                            </div>
                          ))}
                          {dayApts.length > 2 && (
                            <div className="text-[9px] font-bold text-primary pl-1">
                              +{dayApts.length - 2} más
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* CONTENIDO PESTAÑA 2: CONFIGURAR DISPONIBILIDAD */}
        {activeTab === 'availability' && (
          <div>
            {loadingAvailability ? (
              <div className="bg-white rounded-xl shadow-lg p-12 text-center">
                <Loader2 className="h-10 w-10 text-primary animate-spin mx-auto mb-3" />
                <p className="text-gray-600">Cargando configuración de horarios...</p>
              </div>
            ) : loadError ? (
              <div className="bg-white rounded-xl shadow-lg p-8 text-center">
                <AlertCircle className="h-10 w-10 text-red-500 mx-auto mb-3" />
                <p className="text-gray-800 font-medium mb-1">No pudimos cargar tu horario</p>
                <p className="text-sm text-gray-500 mb-5">{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="px-5 py-2.5 bg-primary text-white rounded-xl font-medium hover:opacity-90"
                >
                  Reintentar
                </button>
              </div>
            ) : (
              <>
                {/* Banners de estado */}
                {error && (
                  <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
                    <p className="text-red-600 flex items-center gap-2">
                      <AlertCircle className="h-5 w-5 flex-shrink-0" />
                      {error}
                    </p>
                  </div>
                )}
                {success && (
                  <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4">
                    <p className="text-green-600 flex items-center gap-2">
                      <CheckCircle className="h-5 w-5 flex-shrink-0" />
                      {success}
                    </p>
                  </div>
                )}

                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-white rounded-xl shadow-lg p-6 space-y-6"
                >
                  {/* Duración de la consulta (global) */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Duración de la consulta
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {SLOT_DURATION_OPTIONS.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => { setSlotDuration(option); setSuccess(null); }}
                          className={`px-4 py-2 border rounded-lg text-sm font-medium transition-colors
                            ${parseInt(slotDuration, 10) === option
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-gray-300 text-gray-700 hover:border-gray-400'}`}
                        >
                          {option} min
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Tipo de consulta (global) */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Tipo de consulta
                    </label>
                    <p className="text-xs text-gray-500 -mt-1 mb-2">Puedes marcar varios.</p>
                    <div className="flex flex-wrap gap-2">
                      {CONSULTATION_TYPE_OPTIONS.map((option) => (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={consultationTypes.includes(option)}
                          onClick={() => {
                            setConsultationTypes((prev) => {
                              if (prev.includes(option)) return prev.length > 1 ? prev.filter((t) => t !== option) : prev;
                              return CONSULTATION_TYPE_OPTIONS.filter((t) => t === option || prev.includes(t));
                            });
                            setSuccess(null);
                          }}
                          className={`px-4 py-2 border rounded-lg text-sm font-medium transition-colors
                            ${consultationTypes.includes(option)
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-gray-300 text-gray-700 hover:border-gray-400'}`}
                        >
                          {doctorService.formatConsultationType(option)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Días de atención */}
                  <div className="space-y-3">
                    <h2 className="font-semibold text-gray-700">Días de atención</h2>
                    {days.map((day) => (
                      <DayRow
                        key={day.dayOfWeek}
                        day={day}
                        onToggle={() => handleToggle(day.dayOfWeek)}
                        onAddBlock={(part) => handleAddBlock(day.dayOfWeek, part)}
                        onRemoveBlock={(index) => handleRemoveBlock(day.dayOfWeek, index)}
                        onUpdateBlock={(index, field, value) => handleUpdateBlock(day.dayOfWeek, index, field, value)}
                      />
                    ))}
                  </div>

                  {/* Guardar */}
                  <button
                    type="button"
                    onClick={handleSaveAvailability}
                    disabled={saving}
                    className="w-full py-3 px-4 bg-primary text-white font-semibold rounded-lg
                      hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed
                      transition-colors flex items-center justify-center gap-2"
                  >
                    {saving ? (
                      <><Loader2 className="h-5 w-5 animate-spin" /> Guardando...</>
                    ) : (
                      <><Save className="h-5 w-5" /> Guardar disponibilidad</>
                    )}
                  </button>
                </motion.div>
              </>
            )}
          </div>
        )}
      </div>

      {/* SideDrawer de Detalle de Cita */}
      <SideDrawer
        open={Boolean(drawerAppointment)}
        onClose={() => setDrawerAppointment(null)}
        title="Detalle de la Cita"
      >
        {drawerAppointment && (
          <div className="space-y-6">
            {/* Cabecera del Paciente */}
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="font-bold text-gray-900 text-lg">
                    {drawerAppointment.patient?.firstName} {drawerAppointment.patient?.lastName}
                  </h4>
                  {drawerAppointment.patient?.identification && (
                    <p className="text-xs text-gray-500 mt-0.5">
                      Cédula / ID: {drawerAppointment.patient.identification}
                    </p>
                  )}
                  {drawerAppointment.patient?.gender && (
                    <p className="text-xs text-gray-500">
                      Sexo: {drawerAppointment.patient.gender === 'M' ? 'Masculino' : drawerAppointment.patient.gender === 'F' ? 'Femenino' : drawerAppointment.patient.gender}
                    </p>
                  )}
                </div>
              </div>

              {/* Enlace ver historia del paciente */}
              {user?.role !== 'assistant' && (
                <div className="mt-3 pt-3 border-t border-gray-200">
                  <Link
                    to={`/medico/pacientes/${drawerAppointment.patientId || drawerAppointment.patient?.id}`}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 hover:text-teal-900 hover:underline"
                  >
                    <FileText className="w-4 h-4" />
                    Ver historia del paciente →
                  </Link>
                </div>
              )}
            </div>

            {/* Datos de la Cita */}
            <div className="space-y-3">
              <h5 className="font-semibold text-gray-800 text-sm border-b pb-1">Información de la Consulta</h5>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-gray-500 block">Fecha:</span>
                  <span className="font-medium text-gray-900">{ymdToDmy(drawerAppointment.appointmentDate)}</span>
                </div>
                <div>
                  <span className="text-gray-500 block">Hora:</span>
                  <span className="font-medium text-gray-900">{shortTime(drawerAppointment.appointmentTime)} ({drawerAppointment.duration || 30} min)</span>
                </div>
                <div>
                  <span className="text-gray-500 block">Modalidad:</span>
                  <span className="font-medium text-gray-900 capitalize">{drawerAppointment.type || drawerAppointment.modality || 'Presencial'}</span>
                </div>
                <div>
                  <span className="text-gray-500 block">Estado:</span>
                  <span className="font-medium text-gray-900 flex items-center gap-1">
                    {appointmentStatusLabel(drawerAppointment.status)}
                    {drawerAppointment.confirmedVia === 'whatsapp' && (
                      <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded text-[10px] font-bold">
                        Vía WhatsApp
                      </span>
                    )}
                  </span>
                </div>
              </div>
              <div className="text-xs">
                <span className="text-gray-500 block">Motivo de consulta:</span>
                <span className="font-medium text-gray-900">{drawerAppointment.reasonForVisit || 'Consulta general'}</span>
              </div>
              {(drawerAppointment.clinic || drawerAppointment.clinicLocation) && (
                <div className="text-xs">
                  <span className="text-gray-500 block">Ubicación / Consultorio:</span>
                  <span className="font-medium text-gray-900">
                    {drawerAppointment.clinic?.commercialName || drawerAppointment.clinicLocation?.name}
                    {drawerAppointment.clinicLocation?.city ? ` · ${drawerAppointment.clinicLocation.city}` : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Si está completada: diagnóstico y notas clínicas */}
            {drawerAppointment.status === 'completed' && user?.role !== 'assistant' && (
              <div className="space-y-3 p-4 bg-teal-50/50 rounded-xl border border-teal-100 text-xs">
                <h5 className="font-semibold text-teal-900 text-sm border-b border-teal-200 pb-1">Resumen Clínico</h5>
                {drawerAppointment.diagnosis && (
                  <div>
                    <span className="font-semibold text-teal-800">Diagnóstico:</span>
                    <p className="text-gray-800 mt-0.5">{drawerAppointment.diagnosis}</p>
                  </div>
                )}
                {drawerAppointment.doctorNotes && (
                  <div>
                    <span className="font-semibold text-teal-800">Notas clínicas:</span>
                    <p className="text-gray-800 mt-0.5">{drawerAppointment.doctorNotes}</p>
                  </div>
                )}
              </div>
            )}

            {/* Acciones principales en el drawer */}
            <div className="pt-4 border-t flex flex-col gap-2">
              {user?.role !== 'assistant' && (drawerAppointment.status === 'confirmed' || drawerAppointment.status === 'in_progress') && (
                <button
                  type="button"
                  onClick={() => {
                    const aptId = drawerAppointment.id;
                    setDrawerAppointment(null);
                    navigate(`/medico/consulta/${aptId}`);
                  }}
                  className="w-full py-2.5 px-4 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2 text-sm shadow"
                >
                  <Users className="w-4 h-4" />
                  Atender en Espacio Clínico
                </button>
              )}
              {user?.role !== 'assistant' && drawerAppointment.status === 'completed' && (
                <button
                  type="button"
                  onClick={() => {
                    const aptId = drawerAppointment.id;
                    setDrawerAppointment(null);
                    navigate(`/medico/consulta/${aptId}`);
                  }}
                  className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2 text-sm shadow"
                >
                  <FileText className="w-4 h-4" />
                  Ver en Espacio Clínico
                </button>
              )}
              {/* Aceptar o rechazar también desde el detalle (antes solo se podía en la vista Día) */}
              {drawerAppointment.status === 'pending' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => { await handleConfirmAppointment(drawerAppointment.id); setDrawerAppointment(null); }}
                    className="py-2.5 px-4 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2 text-sm shadow"
                  >
                    <Check className="w-4 h-4" /> Aceptar cita
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelAptId(drawerAppointment.id)}
                    className="py-2.5 px-4 border border-red-200 text-red-600 hover:bg-red-50 font-medium rounded-xl transition flex items-center justify-center gap-2 text-sm"
                  >
                    <X className="w-4 h-4" /> Rechazar
                  </button>
                </div>
              )}
              {canAgenda && (drawerAppointment.status === 'pending' || drawerAppointment.status === 'confirmed') && (
                <button
                  type="button"
                  onClick={() => setMoveApt(drawerAppointment)}
                  className="w-full py-2.5 px-4 border border-gray-300 text-gray-800 hover:bg-gray-50 font-semibold rounded-xl transition flex items-center justify-center gap-2 text-sm"
                >
                  <CalendarClock className="w-4 h-4" /> Mover a otro horario
                </button>
              )}
              {FEATURES.waConfirm && canAgenda && (drawerAppointment.status === 'pending' || drawerAppointment.status === 'confirmed') && (
                <button
                  type="button"
                  onClick={() => handleSendWhatsApp(drawerAppointment.id)}
                  disabled={sendingWaAptId === drawerAppointment.id}
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2 text-sm shadow"
                >
                  {sendingWaAptId === drawerAppointment.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MessageSquare className="w-4 h-4" />
                  )}
                  Enviar confirmación por WhatsApp
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrawerAppointment(null)}
                className="w-full py-2 px-4 border border-gray-200 text-gray-700 hover:bg-gray-100 rounded-xl transition text-sm font-medium"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
      </SideDrawer>

      <MoveAppointmentDrawer appointment={moveApt} onClose={() => setMoveApt(null)} onMoved={handleMoved} />

      <ReasonDrawer
        open={cancelAptId !== null}
        title="Rechazar o cancelar la cita"
        description="La cita queda cancelada, el horario se libera y el paciente recibe el aviso con tu motivo."
        confirmLabel="Cancelar la cita"
        onConfirm={handleCancelAppointment}
        onClose={() => setCancelAptId(null)}
      />
    </div>
  );
}

export default DoctorAgendaPage;
