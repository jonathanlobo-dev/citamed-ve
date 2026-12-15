/**
 * PatientWaitingRoomPage - CitaMed
 * M03 - Sala de Espera Virtual Enterprise
 *
 * LA JOYA DE LA CORONA - Experiencia completa del paciente:
 * - Semáforo visual inteligente
 * - Sillitas virtuales de la cola
 * - Geolocalización + tiempo de llegada
 * - Personas adelante/atrás
 * - Tiempo promedio de consulta
 * - Hora estimada de entrada
 * - Estado del doctor (adelantado/atrasado)
 * - Ejercicio de respiración
 */

import { confirmar } from '../../components/common/confirmar';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  LocationTracker,
  BreathingExercise,
  VirtualChairs,
  SeatPlan,
  PatientPositionCard
} from '../../components/waitingRoom';
import useWaitingRoom from '../../hooks/useWaitingRoom';
import { useAuth } from '../../context/AuthContext';
import './PatientWaitingRoomPage.css';
import { doctorTitle } from '../../utils/doctorTitle';
import PushOptIn from '../../components/common/PushOptIn';
import { displayAddress } from '../../utils/clinicAddress';
import { formatTime12 } from '../../utils/appointmentLabels';

const API_URL = import.meta.env.VITE_SOCKET_URL || (import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '') || 'http://localhost:5000';

// En Safari del iPhone (sin instalar la app) Notification no existe: usarlo sin revisar dejaba la pantalla en blanco
const canNotify = () => typeof Notification !== 'undefined' && Notification.permission === 'granted';
const showNotification = (title, options) => {
  try { new Notification(title, options); } catch { /* Android solo admite avisos desde el service worker */ }
};

const PatientWaitingRoomPage = () => {
  const { appointmentId } = useParams();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const token = localStorage.getItem('citamed_token');

  const {
    connected,
    error,
    myPosition,
    isMyTurn,
    isDoctorOnline,
    doctorPresence: socketPresence,
    setDoctorPresence,
    queue,
    stats,
    checkIn,
    cancelTurn,
    subscribeToDoctor,
    getMyPosition
  } = useWaitingRoom(token, 'patient');

  const [appointment, setAppointment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasPhysicallyArrived, setHasPhysicallyArrived] = useState(false); // Check-in físico en consultorio
  const [showBreathing, setShowBreathing] = useState(false);
  const [clinicLocation, setClinicLocation] = useState(null);
  const [hasArrived, setHasArrived] = useState(false);
  const [localQueue, setLocalQueue] = useState([]); // Cola cargada via API
  const [myQueueEntry, setMyQueueEntry] = useState(null); // Entrada en cola del paciente
  // DEF-26: si falla la carga de mi turno, no se muestra "no estás en la sala" ni el botón de llegada
  const [loadError, setLoadError] = useState(false);
  const [rejoining, setRejoining] = useState(false);
  // DEF-25: aviso visible cuando se pierde la conexión (solo después de haber conectado una vez)
  const everConnectedRef = useRef(false);
  const [doctorStatus, setDoctorStatus] = useState({
    avgConsultationTime: null, // null = el servidor aún no tiene dato real (no se inventa "20 min")
    isAhead: false,
    isDelayed: false,
    delayMinutes: 0
  });

  // Verificar si hoy es el día de la cita (Zona horaria Caracas)
  const isAppointmentToday = useCallback(() => {
    if (!appointment?.appointmentDate) return false;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
    const aptDate = typeof appointment.appointmentDate === 'string'
      ? appointment.appointmentDate.split('T')[0]
      : new Date(appointment.appointmentDate).toISOString().split('T')[0];
    return today === aptDate;
  }, [appointment?.appointmentDate]);

  // Cargar datos de la cita Y la cola del doctor
  useEffect(() => {
    const fetchAppointment = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/appointments/${appointmentId}`,
          {
            headers: { Authorization: `Bearer ${token}` }
          }
        );

        if (response.ok) {
          const data = await response.json();
          setAppointment(data.data);

          // Ubicación de clínica (en producción vendría de la BD)
          setClinicLocation({
            lat: 10.4806 + (Math.random() * 0.02 - 0.01),
            lng: -66.9036 + (Math.random() * 0.02 - 0.01),
            address: displayAddress(data.data.clinic?.address, data.data.clinicLocation?.addressLine1, data.data.locationAddress)
          });

          if (data.data.doctorId) {
            subscribeToDoctor(data.data.doctorId);
            // Cargar cola del doctor via API
            fetchDoctorQueue(data.data.doctorId);
          }

          // Cargar mi entrada en la cola (si existe)
          fetchMyQueueEntry();

          // Verificar si ya hizo check-in FÍSICO (llegó al consultorio)
          if (data.data.queueStatus === 'checked_in' || data.data.queueStatus === 'waiting') {
            setHasPhysicallyArrived(true);
          }
        }
      } catch (err) {
        console.error('Error fetching appointment:', err);
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };

    // Cargar mi posición en la cola
    const fetchMyQueueEntry = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/waiting-room/my-position/${appointmentId}`,
          {
            headers: { Authorization: `Bearer ${token}` }
          }
        );

        if (!response.ok && response.status !== 404) setLoadError(true);
        if (response.ok) {
          setLoadError(false);
          const data = await response.json();
          if (data.data) {
            setMyQueueEntry(data.data);
            // Si ya está checked_in o waiting, marcar como llegada física
            if (['checked_in', 'waiting', 'called', 'in_consultation'].includes(data.data.status)) {
              setHasPhysicallyArrived(true);
            }
          }
        }
      } catch (err) {
        console.error('Error fetching queue entry:', err);
        setLoadError(true);
      }
    };

    // Cargar cola del doctor via API REST (usa el endpoint de chairs para pacientes)
    const fetchDoctorQueue = async (doctorId) => {
      try {
        // Endpoint /chairs/:doctorId para ver las sillitas
        const response = await fetch(
          `${API_URL}/api/waiting-room/chairs/${doctorId}`,
          {
            headers: { Authorization: `Bearer ${token}` }
          }
        );

        if (response.ok) {
          const data = await response.json();
          if (data.data?.chairs) {
            // Convertir chairs a formato de queue
            const queueFromChairs = data.data.chairs
              .filter(c => c.occupied)
              .map(c => ({
                position: c.position,
                status: c.status,
                patient: c.patient,
                patientName: c.patient?.initials || '??',
                isCheckedIn: c.patient?.isCheckedIn
              }));
            setLocalQueue(queueFromChairs);
          }
        }

        // También intentar obtener stats del doctor via queue/:doctorId
        const queueResponse = await fetch(
          `${API_URL}/api/waiting-room/queue/${doctorId}`,
          {
            headers: { Authorization: `Bearer ${token}` }
          }
        );

        if (queueResponse.ok) {
          const queueData = await queueResponse.json();
          if (queueData.data?.queue) {
            setLocalQueue(queueData.data.queue);
          }
          if (queueData.data?.doctorStatus) setDoctorPresence(queueData.data.doctorStatus);
          if (queueData.data?.stats) {
            setDoctorStatus(prev => ({
              ...prev,
              avgConsultationTime: queueData.data.stats.avgConsultationTime || null
            }));
          }
        }
      } catch (err) {
        console.error('Error fetching queue:', err);
      }
    };

    if (appointmentId && token) {
      fetchAppointment();
    } else {
      setLoading(false);
    }
  }, [appointmentId, token, subscribeToDoctor]);

  // Polling de posición y actualización de stats
  useEffect(() => {
    // Siempre hacer polling si estamos en la cola (scheduled o checked_in)
    if (myQueueEntry && appointmentId) {
      getMyPosition(appointmentId);
      const interval = setInterval(() => getMyPosition(appointmentId), 10000);
      return () => clearInterval(interval);
    }
  }, [myQueueEntry, appointmentId, getMyPosition]);

  // Refresca mi turno y el estado de la cita sin recargar (QA Nacho 05/12): al iniciar la consulta
  // la sala pasa a "En consulta" y al finalizar muestra "Consulta finalizada"
  useEffect(() => {
    if (!appointmentId || !token) return undefined;
    const headers = { Authorization: `Bearer ${token}` };
    const tick = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const [p, a] = await Promise.all([
          fetch(`${API_URL}/api/waiting-room/my-position/${appointmentId}`, { headers }),
          fetch(`${API_URL}/api/appointments/${appointmentId}`, { headers }),
        ]);
        if (p.ok) {
          const d = await p.json();
          setLoadError(false);
          if (d.data) setMyQueueEntry((prev) => ({ ...prev, ...d.data }));
        }
        if (a.ok) {
          const d = await a.json();
          if (d.data?.status) setAppointment((prev) => (prev && prev.status !== d.data.status ? { ...prev, status: d.data.status } : prev));
        }
      } catch { /* sin red: se reintenta en el próximo ciclo */ }
    };
    const id = setInterval(tick, 10000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [appointmentId, token]);

  // Actualizar estado del doctor basado en stats
  useEffect(() => {
    if (stats) {
      const avgTime = stats.avgConsultationTime || null;
      const scheduledTime = appointment?.appointmentTime;

      if (avgTime && scheduledTime && myPosition?.position) {
        // Calcular si va adelantado o atrasado
        const now = new Date();
        const [hours, mins] = scheduledTime.split(':').map(Number);
        const scheduled = new Date();
        scheduled.setHours(hours, mins, 0, 0);

        const estimatedWait = (myPosition.position - 1) * avgTime;
        // Nadie entra antes de su hora: antes de la cita salía "va 22 min adelantado"
        const estimatedEntry = new Date(Math.max(now.getTime() + estimatedWait * 60000, scheduled.getTime()));

        const diffMinutes = Math.round((estimatedEntry - scheduled) / 60000);

        setDoctorStatus({
          avgConsultationTime: avgTime,
          isAhead: false,
          isDelayed: diffMinutes > 5,
          delayMinutes: Math.abs(diffMinutes)
        });
      } else if (avgTime) {
        setDoctorStatus(prev => (prev.avgConsultationTime === avgTime ? prev : { ...prev, avgConsultationTime: avgTime }));
      }
    }
  }, [stats, appointment, myPosition]);

  // Check-in físico: cuando el paciente llega al consultorio el día de la cita
  useEffect(() => {
    if (connected) everConnectedRef.current = true;
  }, [connected]);

  // DEF-23: el estado del médico también se consulta por la API (por si la conexión en vivo falla)
  useEffect(() => {
    const doctorId = appointment?.doctorId;
    if (!doctorId || !token) return undefined;
    const load = async () => {
      try {
        const r = await fetch(`${API_URL}/api/waiting-room/queue/${doctorId}`, { headers: { Authorization: `Bearer ${token}` } });
        if (r.ok) {
          const d = await r.json();
          if (d.data?.doctorStatus) setDoctorPresence(d.data.doctorStatus);
        }
      } catch { /* sin red: siguiente ciclo */ }
    };
    // Respaldo de la conexión en vivo: cada 4 s (meta DEC-14: máximo 5 s), al volver a la pestaña y al volver la red
    load();
    const id = setInterval(load, 4000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('online', load);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('online', load);
    };
  }, [appointment?.doctorId, token, setDoctorPresence]);

  // DEF-25: el navegador avisa al instante cuando se va la red (la conexión en vivo tarda ~20 s en notarlo)
  const [browserOffline, setBrowserOffline] = useState(typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const off = () => setBrowserOffline(true);
    const on = () => setBrowserOffline(false);
    window.addEventListener('offline', off);
    window.addEventListener('online', on);
    return () => { window.removeEventListener('offline', off); window.removeEventListener('online', on); };
  }, []);

  // DEF-30 / DEC-07: quien salió de la sala puede volver el mismo día; entra al final de la cola
  const handleRejoin = async () => {
    setRejoining(true);
    try {
      const response = await fetch(`${API_URL}/api/waiting-room/check-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ appointmentId })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        alert(data.message || 'No pudimos devolverte a la sala. Intenta de nuevo.');
        return;
      }
      const entry = data.data?.queueEntry || {};
      setMyQueueEntry((prev) => ({ ...(prev || {}), status: entry.status || 'waiting' }));
      checkIn(appointmentId, appointment.doctorId);
    } catch {
      alert('No pudimos devolverte a la sala. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setRejoining(false);
    }
  };

  const handlePhysicalCheckIn = async () => {
    if (!appointment) return;

    try {
      const response = await fetch(
        `${API_URL}/api/waiting-room/check-in`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ appointmentId })
        }
      );

      if (response.ok) {
        setHasPhysicallyArrived(true);
        checkIn(appointmentId, appointment.doctorId);
        // Confirmar asistencia por la app NO es estar presente: el servidor deja el turno en 'waiting'.
        // Solo "Ya estoy en el consultorio" (confirm-arrival) lo pasa a 'checked_in' (DEF-05)
        setMyQueueEntry(prev => prev ? { ...prev, status: prev.status === 'called' ? 'called' : 'waiting' } : null);
      } else {
        const errorData = await response.json();
        alert(errorData.message || 'Error al confirmar llegada');
      }
    } catch (err) {
      console.error('Error checking in:', err);
    }
  };

  const handleCancelTurn = async () => {
    // El id puede venir del socket (myPosition) o de la consulta REST (myQueueEntry); con el socket caído solo existe el segundo (DEF-07)
    const queueEntryId = myQueueEntry?.queueEntryId || myPosition?.queueEntryId;
    if (!queueEntryId) {
      alert('Todavía estamos cargando tu turno. Intenta de nuevo en unos segundos.');
      return;
    }
    if (!(await confirmar({ mensaje: '¿Salir de la sala de espera de hoy? Tu cita no se cancela; si quieres cancelarla hazlo desde Mis citas.', aceptar: 'Salir de la sala', cancelar: 'Volver', peligro: true }))) return;

    try {
      const response = await fetch(
        `${API_URL}/api/waiting-room/cancel/${queueEntryId}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ reason: 'Cancelado por el paciente' })
        }
      );

      if (response.ok) {
        cancelTurn(queueEntryId, 'Cancelado por el paciente');
        navigate('/paciente/mis-citas');
      } else {
        const data = await response.json().catch(() => ({}));
        alert(data.message || 'No se pudo cancelar tu turno. Intenta de nuevo.');
      }
    } catch (err) {
      console.error('Error cancelling turn:', err);
      alert('No se pudo cancelar tu turno. Revisa tu conexión.');
    }
  };

  // Marcar como "en camino" cuando el paciente sale
  const handleShouldLeave = useCallback(async () => {
    if (canNotify()) {
      showNotification('CitaMed - Sala de Espera', {
        body: '¡Sal ahora! Llegarás justo a tiempo para tu cita.',
        icon: '/favicon.ico'
      });
    }

    // Marcar como "en camino" en el backend
    if (myPosition?.queueEntryId) {
      try {
        await fetch(
          `${API_URL}/api/waiting-room/en-route/${myPosition.queueEntryId}`,
          {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}` }
          }
        );
      } catch (err) {
        console.error('Error marking en_route:', err);
      }
    }
  }, [myPosition, token]);

  // Confirmar llegada física al consultorio (FASE 3)
  const handleConfirmArrival = useCallback(async () => {
    const queueEntryId = myQueueEntry?.queueEntryId || myPosition?.queueEntryId;
    if (!queueEntryId) return;

    try {
      const response = await fetch(
        `${API_URL}/api/waiting-room/confirm-arrival/${queueEntryId}`,
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      if (response.ok) {
        setHasArrived(true);
        setMyQueueEntry((prev) => (prev ? {
          ...prev,
          status: prev.status === 'called' ? 'called' : 'checked_in',
          checkInTime: new Date().toISOString()
        } : prev));
        // Mostrar notificación de éxito
        if (canNotify()) {
          showNotification('CitaMed - ¡Llegaste!', {
            body: 'Tu llegada ha sido registrada. El doctor te llamará pronto.',
            icon: '/favicon.ico'
          });
        }
      } else {
        const data = await response.json().catch(() => ({}));
        alert(data.message || 'No se pudo avisar tu llegada. Intenta de nuevo.');
      }
    } catch (err) {
      console.error('Error confirming arrival:', err);
      alert('No se pudo avisar tu llegada. Revisa tu conexión.');
    }
  }, [myPosition, myQueueEntry, token]);

  // Handler legacy para compatibilidad
  const handleArrived = useCallback(() => {
    handleConfirmArrival();
  }, [handleConfirmArrival]);

  // Pedir permiso de notificaciones
  useEffect(() => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try { Promise.resolve(Notification.requestPermission()).catch(() => {}); } catch { /* Safari viejo */ }
    }
  }, []);

  // Construir data para VirtualChairs
  const buildChairsData = () => {
    // Usar la cola de WebSocket si existe, sino usar la cargada por API
    const activeQueue = queue?.length > 0 ? queue : localQueue;
    const totalChairs = Math.max(activeQueue?.length || 0, 8);
    const chairs = [];

    for (let i = 1; i <= totalChairs; i++) {
      const queueEntry = activeQueue?.find(q => q.position === i);
      const patientName = queueEntry?.patientName || queueEntry?.patient?.name || '';
      chairs.push({
        position: i,
        occupied: !!queueEntry,
        status: queueEntry?.status || 'empty',
        patient: queueEntry ? {
          initials: patientName.split(' ').map(n => n[0]).join('').slice(0, 2) || '??',
          isInConsultation: queueEntry.status === 'in_consultation',
          isCalled: queueEntry.status === 'called',
          isCheckedIn: queueEntry.status === 'checked_in' || queueEntry.isCheckedIn
        } : null
      });
    }

    return chairs;
  };

  // Obtener total en cola
  const getQueueLength = () => {
    const activeQueue = queue?.length > 0 ? queue : localQueue;
    return activeQueue?.length || 0;
  };

  // Calcular hora estimada de entrada
  const getEstimatedEntryTime = () => {
    if (!myPosition?.position) return null;
    // Con gente delante y sin duración real no se inventa una hora
    if (myPosition.position > 1 && !doctorStatus.avgConsultationTime) return null;

    const now = new Date();
    const waitMinutes = (myPosition.position - 1) * (doctorStatus.avgConsultationTime || 0);
    let entry = new Date(now.getTime() + waitMinutes * 60000);
    // La hora estimada nunca es antes de la hora de la cita
    const [h, m] = String(appointment?.appointmentTime || '').split(':').map(Number);
    if (!Number.isNaN(h)) {
      const scheduled = new Date();
      scheduled.setHours(h, m || 0, 0, 0);
      if (scheduled > entry) entry = scheduled;
    }

    return entry.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  if (loading) {
    return (
      <div className="waiting-room-page loading">
        <div className="loading-container">
          <div className="loading-pulse"></div>
          <p>Cargando sala de espera...</p>
        </div>
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="waiting-room-page error-state">
        <div className="error-container">
          <div className="error-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h2>Cita no encontrada</h2>
          <p>No pudimos encontrar la información de tu cita.</p>
          <button onClick={() => navigate('/paciente/mis-citas')} className="btn-primary">
            Ver mis citas
          </button>
        </div>
      </div>
    );
  }

  const doctorName = `${doctorTitle(appointment.doctor?.gender)} ${appointment.doctor?.firstName || ''} ${appointment.doctor?.lastName || ''}`.trim();
  const specialty = appointment.doctorProfile?.specialty?.name || 'Medicina General';
  // Usar myQueueEntry primero, luego myPosition del WebSocket
  const position = myQueueEntry?.position || myPosition?.position || 0;
  const currentStatus = myQueueEntry?.status || myPosition?.status || 'scheduled';
  const estimatedMinutes = myQueueEntry?.estimatedWaitMinutes || myPosition?.estimatedMinutes || ((position - 1) * (doctorStatus.avgConsultationTime || 0));
  // Igual que el semáforo y la tarjeta de afuera: los que van antes según el puesto
  // (appointmentsAhead del servidor podía venir en 0 y decía "0 personas delante").
  // El servidor ya cuenta con la regla de la sala (primero los que llegaron); si no lo trae, por puesto
  // DEF-19: la API de mi turno lo manda como appointmentsAhead; el socket como peopleAhead
  const aheadFromServer = [myQueueEntry?.appointmentsAhead, myQueueEntry?.peopleAhead, myPosition?.peopleAhead].find((v) => Number.isFinite(v));
  const peopleAhead = Number.isFinite(aheadFromServer) ? aheadFromServer : Math.max(0, position - 1);
  const peopleBehind = Math.max(0, (queue?.length || localQueue?.length || 0) - position);

  const isToday = isAppointmentToday();
  const isConfirmed = appointment?.status === 'confirmed';
  const isPending = appointment?.status === 'pending';
  // Determinar si el usuario necesita confirmar llegada (está en cola pero no ha hecho check-in físico)
  const needsArrivalConfirmation = myQueueEntry && ['scheduled', 'en_route'].includes(currentStatus) && isToday && isConfirmed;
  // Al iniciar o finalizar la consulta ya no es "tu turno" ni se puede cancelar (QA Nacho 06/12)
  const consultationStarted = ['in_consultation', 'completed'].includes(currentStatus) || appointment?.status === 'completed';
  // Pendiente o de otro día: se ve la sala, sin llegada, demora ni hora estimada (QA Nacho 08/12)
  const isPreview = isPending || !isToday;
  const isTurnActive = (isMyTurn || currentStatus === 'called') && !consultationStarted;
  // DEF-23 / DEC-09: estado de la sala del médico
  const presence = socketPresence || (isDoctorOnline ? 'attending' : 'closed');
  const presenceText = presence === 'attending' ? 'Médico atendiendo'
    : presence === 'paused' ? 'Médico en pausa: nadie pierde su lugar'
      : 'El médico aún no abre su sala';
  const showConnectionLost = !isPreview && (browserOffline || (everConnectedRef.current && !connected));

  return (
    <div className="waiting-room-page enterprise">
      {/* Header */}
      <header className="wr-header">
        <div className="header-left">
          <button onClick={() => navigate(-1)} className="btn-back" aria-label="Volver">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="header-info">
            <h1>Sala de Espera Virtual</h1>
            <div className="header-meta">
              <span className="doctor-name">{doctorName}</span>
              <span className="separator">•</span>
              <span className="specialty">{specialty}</span>
            </div>
          </div>
        </div>
        <div className="header-center">
          <div className={`connection-badge ${connected ? 'online' : 'offline'}`}>
            <span className="connection-dot"></span>
            <span className="connection-text">{connected ? 'En línea' : 'Reconectando...'}</span>
          </div>
        </div>
        <div className="header-right">
          <Link to="/paciente/mis-citas" className="nav-link">Mis Citas</Link>
          <Link to="/dashboard" className="nav-link">Dashboard</Link>
          <button onClick={handleLogout} className="btn-logout" title="Cerrar sesión">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </header>

      {error && !isPreview && (
        <div className="error-banner">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      {showConnectionLost && (
        <div role="status" className="mx-4 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
          Conexión perdida. Reconectando... Tu lugar en la sala se mantiene.
        </div>
      )}

      <main className="wr-content">
        {/* Banner prominente cuando es tu turno */}
        {isTurnActive && (
          <div className="your-turn-banner" role="alert">
            <div className="your-turn-icon">📢</div>
            <div className="your-turn-content">
              <h2>¡Es tu turno!</h2>
              <p>El médico te está esperando en el consultorio.</p>
            </div>
          </div>
        )}

        {/* Vista cuando NO tienes entrada en cola (caso raro - cita sin cola) */}
        {loadError && !myQueueEntry ? (
          /* DEF-26: un fallo de carga no es "no estás en la sala" */
          <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-xl font-bold text-[#0D304B]">No pudimos cargar tu sala</p>
            <p className="mt-1 text-sm text-slate-700">Revisa tu conexión. Tu lugar no cambia mientras tanto.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-4 min-h-[44px] rounded-xl bg-[#0F766E] px-5 py-3 font-bold text-white">
              Reintentar
            </button>
          </div>
        ) : !myQueueEntry ? (
          <div className="pre-checkin no-queue">
            <div className="checkin-card">
              <div className="card-header warning">
                <div className="card-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <h2>Cita Programada</h2>
                <p>
                  {isPending
                    ? 'Tu cita está pendiente de confirmación médica'
                    : isToday
                      ? 'Confirma tu llegada para entrar a la cola'
                      : 'Esta cita está programada para otra fecha'}
                </p>
              </div>

              <div className="appointment-details">
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">Doctor</span>
                    <span className="detail-value">{doctorName}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Hora programada</span>
                    <span className="detail-value highlight">{formatTime12(appointment.appointmentTime)}</span>
                  </div>
                </div>
              </div>

              {isPending && (
                <div className="pending-confirmation-banner" style={{ margin: '16px 0' }}>
                  <span>⏳ Esperando confirmación del médico</span>
                </div>
              )}

              {isConfirmed && isToday && (
                <button
                  type="button"
                  onClick={handlePhysicalCheckIn}
                  className="btn-primary"
                  style={{ marginTop: '16px', width: '100%', padding: '12px' }}
                >
                  Confirmar Llegada / Check-in
                </button>
              )}

              <p className="checkin-hint">Contacta a la clínica si tienes dudas sobre tu cita.</p>
            </div>

            <VirtualChairs
              chairs={buildChairsData()}
              totalInQueue={getQueueLength()}
              inConsultation={localQueue?.some(q => q.status === 'in_consultation')}
              myPosition={null}
            />
          </div>
        ) : (String(appointment?.status || '').startsWith('cancelled') || ['cancelled', 'no_show'].includes(currentStatus)) ? (
          /* Cita cancelada o turno retirado: la sala ya no está activa (QA 13/12) */
          <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-xl font-bold text-[#0D304B]">
              {String(appointment?.status || '').startsWith('cancelled') ? 'Esta cita fue cancelada' : 'Saliste de la sala de espera de hoy'}
            </p>
            <p className="mt-1 text-sm text-slate-700">
              {String(appointment?.status || '').startsWith('cancelled')
                ? 'Si necesitas atención, agenda una cita nueva.'
                : 'Tu cita sigue registrada. Si quieres cancelarla o cambiarla, hazlo desde Mis citas.'}
            </p>
            {!String(appointment?.status || '').startsWith('cancelled') && currentStatus === 'cancelled' && isToday && isConfirmed && (
              <button type="button" onClick={handleRejoin} disabled={rejoining}
                className="mt-4 mr-2 inline-block min-h-[44px] rounded-xl border-2 border-[#00B9A5] px-5 py-3 font-bold text-[#00B9A5] disabled:opacity-50">
                {rejoining ? 'Volviendo...' : 'Volver a la sala'}
              </button>
            )}
            <Link to="/paciente/mis-citas" className="mt-4 inline-block rounded-xl bg-[#0F766E] px-5 py-3 font-bold text-white">Ir a Mis citas</Link>
          </div>
        ) : (
          /* Vista Post Check-in - En cola */
          <div className="in-queue">
            {isPreview && (
              <div className="mb-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-900">
                <p className="font-bold">Vista previa de tu sala</p>
                <p className="text-sm mt-1">{isPending ? 'Tu médico aún no confirma la cita. ' : ''}{isToday ? '' : 'La sala se activa el día de tu cita. '}Así se verá tu silla; te avisaremos cuando cambie.</p>
              </div>
            )}
            {appointment?.status !== 'completed' && <PushOptIn className="mb-4" />}
            {/* Tu turno + plano de sillas (diseño de Nacho, 03/12): tu silla avanza hacia el consultorio */}
            {appointment?.status === 'completed' ? (
              <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                <p className="text-xl font-bold text-emerald-800">Consulta finalizada</p>
                <p className="mt-1 text-sm text-slate-700">Gracias por venir. Tus documentos quedan guardados en Mi historia.</p>
                <div className="mt-4 flex flex-col sm:flex-row gap-2 justify-center">
                  <Link to={`/paciente/mi-historia?consulta=${appointmentId}`} className="rounded-xl bg-[#0F766E] px-5 py-3 font-bold text-white">Ver esta consulta</Link>
                  <Link to="/paciente/mis-citas" className="rounded-xl border-2 border-slate-300 bg-white px-5 py-3 font-bold text-[#0D304B]">Calificar en Mis citas</Link>
                </div>
              </div>
            ) : (
            <SeatPlan
              inConsultation={currentStatus === 'in_consultation'}
              position={position}
              total={getQueueLength()}
              called={isTurnActive}
              arrived={hasArrived || currentStatus === 'checked_in' || Boolean(myQueueEntry?.checkInTime)}
              onArrive={isPreview ? undefined : handleConfirmArrival}
              patientName={user?.firstName}
              estimatedTime={isPreview ? null : getEstimatedEntryTime()}
              avgMinutes={doctorStatus.avgConsultationTime}
            />
            )}

            {/* Con la consulta finalizada no se muestran cola, demora ni ubicación (QA Nacho 08/12) */}
            {appointment?.status !== 'completed' && (
            <>
            {/* Estado del médico (no aplica en vista previa) */}
            {!isPreview && (
            <div className="top-row">
              {/* Panel de estadísticas del doctor */}
              <div className="doctor-stats-panel">
                <h3>Estado de la Consulta</h3>

                <div className="stats-grid">
                  {doctorStatus.avgConsultationTime && (
                  <div className="stat-item">
                    <span className="stat-icon">⏱️</span>
                    <div className="stat-content">
                      <span className="stat-value">{doctorStatus.avgConsultationTime} min</span>
                      <span className="stat-label">Duración promedio</span>
                    </div>
                  </div>
                  )}

                  {getEstimatedEntryTime() && (
                  <div className="stat-item">
                    <span className="stat-icon">🕐</span>
                    <div className="stat-content">
                      <span className="stat-value">{getEstimatedEntryTime()}</span>
                      <span className="stat-label">Hora estimada entrada</span>
                    </div>
                  </div>
                  )}

                  <div className="stat-item">
                    <span className="stat-icon">👥</span>
                    <div className="stat-content">
                      <span className="stat-value">{peopleAhead}</span>
                      <span className="stat-label">Personas delante</span>
                    </div>
                  </div>

                  <div className="stat-item">
                    <span className="stat-icon">👤</span>
                    <div className="stat-content">
                      <span className="stat-value">{peopleBehind}</span>
                      <span className="stat-label">Personas detrás</span>
                    </div>
                  </div>
                </div>

                {/* Estado adelantado/atrasado */}
                <div className={`doctor-timing ${doctorStatus.isDelayed ? 'delayed' : doctorStatus.isAhead ? 'ahead' : 'on-time'}`}>
                  {doctorStatus.isDelayed ? (
                    <>
                      <span className="timing-icon">⚠️</span>
                      <span>El doctor va {doctorStatus.delayMinutes} min atrasado</span>
                    </>
                  ) : doctorStatus.isAhead ? (
                    <>
                      <span className="timing-icon">🚀</span>
                      <span>El doctor va {doctorStatus.delayMinutes} min adelantado</span>
                    </>
                  ) : presence === 'attending' ? (
                    <>
                      <span className="timing-icon">✅</span>
                      <span>El médico está atendiendo</span>
                    </>
                  ) : presence === 'paused' ? (
                    <>
                      <span className="timing-icon">⏸️</span>
                      <span>El médico pausó la atención. Nadie pierde su lugar.</span>
                    </>
                  ) : (
                    <>
                      <span className="timing-icon">⏳</span>
                      <span>Te avisaremos cuando el médico abra su sala</span>
                    </>
                  )}
                </div>

                {/* Estado online del doctor */}
                <div className={`doctor-online-status ${presence === 'attending' ? 'online' : 'offline'}`}>
                  <span className="status-dot"></span>
                  <span>{presenceText}</span>
                </div>
              </div>
            </div>

            )}

            {/* Fila inferior: Ubicación + Info de cita */}
            <div className="bottom-row">
              <LocationTracker
                clinicLocation={clinicLocation}
                estimatedWaitMinutes={estimatedMinutes}
                position={position}
                onShouldLeave={handleShouldLeave}
                onArrived={handleArrived}
              />

              <div className="appointment-panel">
                <h3>Tu Cita</h3>
                <div className="panel-content">
                  <div className="info-row">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    <div>
                      <span className="row-label">Doctor</span>
                      <span className="row-value">{doctorName}</span>
                    </div>
                  </div>
                  <div className="info-row">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <div>
                      <span className="row-label">Hora programada</span>
                      <span className="row-value">{formatTime12(appointment.appointmentTime)}</span>
                    </div>
                  </div>
                  <div className="info-row">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    </svg>
                    <div>
                      <span className="row-label">Ubicación</span>
                      <span className="row-value">{clinicLocation?.address || 'No especificada'}</span>
                    </div>
                  </div>

                  {/* Estado actual en la cola */}
                  <div className={`queue-status-indicator status-${currentStatus}`}>
                    {currentStatus === 'scheduled' && (
                      <>📋 Agendado - Ya estás en la cola</>
                    )}
                    {currentStatus === 'en_route' && (
                      <>🚗 En camino al consultorio</>
                    )}
                    {currentStatus === 'waiting' && (
                      <>✅ Asistencia confirmada, avísanos al llegar</>
                    )}
                    {currentStatus === 'checked_in' && (
                      <>✅ Presente en el consultorio</>
                    )}
                    {currentStatus === 'called' && (
                      <>📢 ¡Es tu turno!</>
                    )}
                    {currentStatus === 'in_consultation' && (
                      <>👨‍⚕️ En consulta</>
                    )}
                  </div>

                  {hasArrived && (
                    <div className="arrived-indicator">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Estás en el consultorio
                    </div>
                  )}
                </div>

                <div className="panel-actions">
                  {isPending && (
                    <div className="pending-confirmation-banner">
                      <span>⏳ Esperando confirmación del médico</span>
                    </div>
                  )}
                  {/* Botón de confirmar llegada cuando aplica */}
                  {needsArrivalConfirmation && (
                    <button onClick={handlePhysicalCheckIn} className="btn-arrival">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="18" height="18">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      Confirmar Llegada
                    </button>
                  )}
                  {!consultationStarted && (
                    <button onClick={handleCancelTurn} className="btn-cancel">
                      Salir de la sala (no cancela tu cita)
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Ejercicio de respiración */}
            <div className="breathing-section">
              {showBreathing ? (
                <BreathingExercise onToggle={() => setShowBreathing(false)} />
              ) : (
                <button className="breathing-toggle" onClick={() => setShowBreathing(true)}>
                  <span className="breathing-icon">🧘</span>
                  <span>¿Nervioso? Prueba el ejercicio de respiración</span>
                </button>
              )}
            </div>
            </>
            )}
          </div>
        )}
      </main>

      <footer className="wr-footer">
        <p>CitaMed - Sala de Espera Virtual</p>
      </footer>
    </div>
  );
};

export default PatientWaitingRoomPage;
