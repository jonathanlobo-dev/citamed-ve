/**
 * DoctorWaitingRoomPage - CITAMED.VE
 * M03 - Sala de Espera Virtual
 *
 * Dashboard del doctor para manejar la cola en tiempo real
 */

import { confirmar } from '../../components/common/confirmar';
import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import DoctorQueueDashboard from '../../components/waitingRoom/DoctorQueueDashboard';
import AssistantDoctorBanner from '../../components/assistant/AssistantDoctorBanner';
import Navbar from '../../components/common/Navbar/Navbar';
import useWaitingRoom from '../../hooks/useWaitingRoom';
import { useAuth } from '../../context/AuthContext';
import appointmentService from '../../services/appointmentService';
import prescriptionAPI from '../../services/prescriptionService';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { saveRoomOpen, saveRoomPaused, savedRoom } from '../../utils/roomRules';
import './DoctorWaitingRoomPage.css';

const DoctorWaitingRoomPage = () => {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const token = localStorage.getItem('citamed_token');
  const user = authUser || JSON.parse(localStorage.getItem('citamed_user') || '{}');

  const {
    connected,
    reconnecting,
    error,
    queue,
    stats,
    room: liveRoom,
    goOnline,
    goOffline
  } = useWaitingRoom(token, 'doctor');

  // Estado de la sala según el servidor: abierta, en pausa o fuera de horario (DEC-22)
  const [room, setRoom] = useState(null);
  const isOnline = room?.status ? room.status === 'attending' : Boolean(savedRoom());
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [localQueue, setLocalQueue] = useState([]);
  const [localStats, setLocalStats] = useState({});

  // Expediente mínimo y alergias del paciente
  const [currentPatientHistory, setCurrentPatientHistory] = useState(null);
  const [loadingCurrentHistory, setLoadingCurrentHistory] = useState(false);

  // Sincronizar historial del paciente actualmente en consulta (solo para médico)
  useEffect(() => {
    if (user?.role === 'assistant') {
      setCurrentPatientHistory(null);
      return;
    }
    const inConsultation = localQueue.find((p) => p.status === 'in_consultation');
    const pId = inConsultation?.patientId || inConsultation?.patient?.id;
    if (pId) {
      setLoadingCurrentHistory(true);
      appointmentService
        .getPatientHistory(pId)
        .then((res) => setCurrentPatientHistory(res.data))
        .catch((err) => {
          console.error('Error cargando historial de paciente en consulta:', err);
          setCurrentPatientHistory(null);
        })
        .finally(() => setLoadingCurrentHistory(false));
    } else {
      setCurrentPatientHistory(null);
    }
  }, [localQueue, user?.role]);

  // Cargar cola inicial via API
  useEffect(() => {
    const fetchQueue = async () => {
      try {
        const response = await api.get('/waiting-room/queue');
        const data = response.data;
        setLocalQueue(data.data?.queue || []);
        setLocalStats(data.data?.stats || {});
        setRoom(data.data?.room || null);
      } catch (err) {
        console.error('Error fetching queue:', err);
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchQueue();
    } else {
      // Sin token, dejar de cargar y mostrar la página vacía
      setLoading(false);
    }
  }, [token]);

  // Actualizar con datos de WebSocket
  useEffect(() => {
    if (queue.length > 0) {
      setLocalQueue(queue);
    }
    if (Object.keys(stats).length > 0) {
      setLocalStats(stats);
    }
  }, [queue, stats]);

  useEffect(() => { if (liveRoom) setRoom(liveRoom); }, [liveRoom]);

  // Respaldo cada minuto: la hora cambia lo que se puede hacer, y la asistente no recibe la lista en vivo
  useEffect(() => {
    if (!token) return undefined;
    const id = setInterval(() => { if (document.visibilityState === 'visible') refreshQueue(); }, 60000);
    return () => clearInterval(id);
  }, [token]);

  const handleGoOnline = async () => {
    const open = async (outsideHours) => {
      const res = await api.post('/waiting-room/open', { outsideHours });
      saveRoomOpen(outsideHours);
      setRoom(res.data?.data || null);
      goOnline();
    };
    setActionLoading(true);
    try {
      await open(false);
    } catch (err) {
      const data = err.response?.data;
      if (data?.code !== 'OUTSIDE_HOURS') {
        toast.error(data?.message || 'No se pudo abrir la sala');
      } else if (await confirmar({
        titulo: 'Fuera de tu horario',
        mensaje: `${data.message} Si la abres ahora, queda registrado y avisamos a tus pacientes de hoy.`,
        aceptar: 'Abrir fuera de horario',
        cancelar: 'Volver'
      })) {
        try { await open(true); } catch (e) { toast.error(e.response?.data?.message || 'No se pudo abrir la sala'); }
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleGoOffline = () => {
    saveRoomPaused();
    goOffline();
    setRoom((prev) => ({ ...(prev || {}), status: 'paused', canCall: false, canOpen: true, message: null }));
  };

  // Acciones simples sobre un turno: avisa el resultado y vuelve a cargar la lista
  const runAction = async (request, okMessage, failMessage) => {
    setActionLoading(true);
    try {
      await request();
      if (okMessage) toast.success(okMessage);
    } catch (err) {
      toast.error(err.response?.data?.message || failMessage);
    } finally {
      await refreshQueue();
      setActionLoading(false);
    }
  };
  const handleOfferEarly = (id) => runAction(
    () => api.post(`/waiting-room/offer-early/${id}`), 'Le preguntamos si puede venir antes', 'No se pudo ofrecer adelantar'
  );
  const handleUndoCall = (id) => runAction(
    () => api.post(`/waiting-room/undo-call/${id}`), 'El paciente volvió a la espera', 'No se pudo quitar el llamado'
  );

  const handleCallNext = async () => {
    setActionLoading(true);
    try {
      // Una sola vía: antes también se emitía por la conexión en vivo y se llamaba a dos pacientes
      const res = await api.post('/waiting-room/call-next');
      if (!res.data?.data) toast(res.data?.message || 'No hay más pacientes en la cola');
      await refreshQueue();
    } catch (err) {
      console.error('Error calling next:', err);
      toast.error(err.response?.data?.message || 'No se pudo llamar al siguiente paciente');
      await refreshQueue();
    } finally {
      setActionLoading(false);
    }
  };

  const handleCallPatient = async (queueEntryId) => {
    setActionLoading(true);
    try {
      await api.post(`/waiting-room/call/${queueEntryId}`);
      await refreshQueue();
    } catch (err) {
      console.error('Error calling patient:', err);
      toast.error(err.response?.data?.message || 'No se pudo llamar a este paciente');
      await refreshQueue();
    } finally {
      setActionLoading(false);
    }
  };

  const handlePhysicalCheckIn = async (queueEntryId) => {
    setActionLoading(true);
    try {
      await api.put(`/waiting-room/physical-check-in/${queueEntryId}`);
      await refreshQueue();
    } catch (err) {
      console.error('Error recording physical check-in:', err);
      toast.error(err.response?.data?.message || 'No se pudo marcar la llegada del paciente');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStartConsultation = async (queueEntryId, appointmentId) => {
    if (user?.role === 'assistant') return;
    setActionLoading(true);
    try {
      const response = await api.post(`/waiting-room/start-consultation/${queueEntryId}`);
      const entry = localQueue.find((q) => q.id === queueEntryId);
      let aptId = appointmentId || entry?.appointmentId || entry?.appointment?.id;

      if (response.data?.data?.appointmentId) {
        aptId = response.data.data.appointmentId;
      }
      if (aptId) {
        navigate(`/medico/consulta/${aptId}`);
      } else {
        await refreshQueue();
      }
    } catch (err) {
      console.error('Error starting consultation:', err);
      // Ej.: ya hay otra consulta abierta (regla de un paciente a la vez); antes fallaba en silencio
      toast.error(err?.response?.data?.message || 'No se pudo iniciar la consulta. Intenta de nuevo.');
      await refreshQueue();
    } finally {
      setActionLoading(false);
    }
  };

  const handleEndConsultation = (queueEntryId, appointmentId) => {
    if (user?.role === 'assistant') return;
    const entry = localQueue.find((q) => q.id === queueEntryId);
    const aptId = appointmentId || entry?.appointmentId || entry?.appointment?.id || queueEntryId;
    if (aptId) {
      navigate(`/medico/consulta/${aptId}`);
    }
  };

  const handleDownloadPrescriptionPdf = async (prescriptionId) => {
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

  const handleMarkNoShow = async (queueEntryId) => {
    if (!(await confirmar({ mensaje: '¿Marcar al paciente como no presentado?', aceptar: 'Marcar' }))) return;

    setActionLoading(true);
    try {
      await api.put(`/waiting-room/no-show/${queueEntryId}`);
      await refreshQueue();
    } catch (err) {
      console.error('Error marking no-show:', err);
      toast.error(err.response?.data?.message || 'No se pudo marcar como No asistió');
    } finally {
      setActionLoading(false);
    }
  };

  const refreshQueue = async () => {
    try {
      const response = await api.get('/waiting-room/queue');
      const data = response.data;
      setLocalQueue(data.data?.queue || []);
      setLocalStats(data.data?.stats || {});
      if (data.data?.room) setRoom(data.data.room);
    } catch (err) {
      console.error('Error refreshing queue:', err);
    }
  };

  if (loading) {
    return (
      <div className="doctor-waiting-room loading">
        <div className="spinner"></div>
        <p>Cargando panel de consultas...</p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="doctor-waiting-room error">
        <p>Sesión no válida. Por favor inicie sesión nuevamente.</p>
        <button onClick={() => navigate('/login')} className="btn-primary">
          Ir a Login
        </button>
      </div>
    );
  }


  return (
    <div className="doctor-waiting-room">
      <Navbar />
      {user?.role === 'assistant' && <AssistantDoctorBanner />}

      {error && (
        <div className="error-banner">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          {error}
        </div>
      )}

      {reconnecting && (
        <div className="connection-warning">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
          </svg>
          Conexión perdida. Reconectando...
        </div>
      )}

      {!connected && !reconnecting && (
        <div className="connection-warning">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
          </svg>
          Sin conexión en tiempo real. Mostrando datos actualizados periódicamente.
        </div>
      )}

      <main className="doctor-wr-content">
        <DoctorQueueDashboard
          queue={localQueue}
          stats={localStats}
          isOnline={isOnline}
          room={room}
          onOfferEarly={handleOfferEarly}
          onUndoCall={handleUndoCall}
          actionLoading={actionLoading}
          userRole={user?.role}
          onGoOnline={handleGoOnline}
          onGoOffline={handleGoOffline}
          onCallNext={handleCallNext}
          onCallPatient={handleCallPatient}
          onPhysicalCheckIn={handlePhysicalCheckIn}
          onStartConsultation={handleStartConsultation}
          onEndConsultation={handleEndConsultation}
          onMarkNoShow={handleMarkNoShow}
          currentPatientHistory={currentPatientHistory}
          loadingCurrentHistory={loadingCurrentHistory}
          onDownloadPrescriptionPdf={handleDownloadPrescriptionPdf}
        />
      </main>
    </div>
  );
};

export default DoctorWaitingRoomPage;
