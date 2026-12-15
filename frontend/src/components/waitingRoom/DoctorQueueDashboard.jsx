/**
 * DoctorQueueDashboard - CITAMED.VE
 * M03 - Sala de Espera Virtual
 *
 * Dashboard del doctor para manejar la cola en tiempo real
 */

import { useState, useEffect } from 'react';
import './DoctorQueueDashboard.css';
import { formatTime12 } from '../../utils/appointmentLabels';

const DoctorQueueDashboard = ({
  queue = [],
  stats = {},
  onCallNext,
  onCallPatient,
  onStartConsultation,
  onEndConsultation,
  onMarkNoShow,
  onPhysicalCheckIn,
  userRole = 'doctor',
  isOnline = false,
  onGoOnline,
  onGoOffline,
  actionLoading = false,
  currentPatientHistory = null,
  loadingCurrentHistory = false,
  onDownloadPrescriptionPdf = null
}) => {
  const [currentPatient, setCurrentPatient] = useState(null);
  const [showPastConsultations, setShowPastConsultations] = useState(false);

  useEffect(() => {
    const inConsultation = queue.find(p => p.status === 'in_consultation');
    setCurrentPatient(inConsultation || null);
  }, [queue]);

  const activeQueue = queue.filter(p => ['scheduled', 'waiting', 'en_route', 'checked_in', 'called', 'in_consultation'].includes(p.status));
  const waitingPatients = queue.filter(p => ['scheduled', 'waiting', 'en_route', 'checked_in'].includes(p.status));
  // El botón grande llama por nombre al primero de la lista (el mismo orden que ve el médico)
  const nextUp = activeQueue.find(p => ['scheduled', 'waiting', 'en_route', 'checked_in'].includes(p.status)) || null;
  const calledPatient = queue.find(p => p.status === 'called');

  // Contadores por estado
  const patientsScheduled = queue.filter(p => p.status === 'scheduled').length;
  const patientsWaiting = queue.filter(p => p.status === 'waiting').length;
  const patientsPresent = queue.filter(p => p.status === 'checked_in').length;

  // B2: Chips de estado (Agendado, En cola, Llegó, Llamado, En consulta)
  const getPatientStatusBadge = (status) => {
    switch (status) {
      case 'scheduled':
        return <span className="patient-status-badge scheduled">Agendado</span>;
      case 'waiting':
        return <span className="patient-status-badge waiting">En cola</span>;
      case 'en_route':
        return <span className="patient-status-badge en-route">En camino</span>;
      case 'checked_in':
        return <span className="patient-status-badge present">Llegó</span>;
      case 'called':
        return <span className="patient-status-badge called">Llamado</span>;
      case 'in_consultation':
        return <span className="patient-status-badge in-consultation">En consulta</span>;
      default:
        return null;
    }
  };

  // Regla de la sala (13/12): quien no llegó y ya pasaron 15 min de su hora se marca para que
  // el médico decida (No asistió) en vez de mostrarlo como "Agendado" con espera 0.
  const nowCaracas = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  const isOverdue = (p) => {
    if (!['scheduled', 'waiting', 'en_route'].includes(p.status) || !p.appointmentTime) return false;
    const [h, m] = String(p.appointmentTime).split(':').map(Number);
    const [nh, nm] = nowCaracas.split(':').map(Number);
    return nh * 60 + nm - (h * 60 + m) > 15;
  };

  const formatTime = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="doctor-dashboard">
      {/* Header con estado online y botón grande de llamar al siguiente */}
      <div className="dashboard-header">
        <div className="header-title">
          <h2>Panel de Consultas del Día</h2>
          <p className="today-date">
            {new Date().toLocaleDateString('es-VE', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })}
          </p>
        </div>
        <div className="header-actions">
          {/* B2: Botón grande Llamar al siguiente */}
          <button
            type="button"
            className="btn btn-call-next-hero"
            onClick={() => (nextUp && onCallPatient ? onCallPatient(nextUp.id) : onCallNext())}
            disabled={actionLoading || !!currentPatient || !!calledPatient || !nextUp}
            title={nextUp ? `Llamar a ${nextUp.patient?.name || 'el siguiente paciente'}` : 'No hay pacientes esperando'}
          >
            {nextUp ? `Llamar a ${nextUp.patient?.name || 'el siguiente'}` : 'Nadie en espera'}
          </button>

          {userRole !== 'assistant' && (
            <button
              type="button"
              className={`online-toggle ${isOnline ? 'online' : 'offline'}`}
              onClick={isOnline ? onGoOffline : onGoOnline}
              disabled={actionLoading}
            >
              <span className="status-dot"></span>
              {isOnline ? 'Atendiendo' : 'En pausa · tocar para atender'}
            </button>
          )}
        </div>
      </div>

      {/* Estadísticas del día */}
      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-value">{patientsScheduled}</span>
          <span className="stat-label">Agendados</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">{patientsWaiting}</span>
          <span className="stat-label">En cola</span>
        </div>
        <div className="stat-card highlight-green">
          <span className="stat-value">{patientsPresent}</span>
          <span className="stat-label">Llegaron</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">{stats.completedToday || 0}</span>
          <span className="stat-label">Atendidos hoy</span>
        </div>
      </div>

      {/* Tiempo promedio */}
      <div className="time-stats">
        <div className="time-stat">
          <span className="time-value">{stats.avgWaitTime || 0} min</span>
          <span className="time-label">Espera promedio</span>
        </div>
        <div className="time-stat">
          <span className="time-value">{stats.avgConsultationTime ? `${stats.avgConsultationTime} min` : 'Sin datos aún'}</span>
          <span className="time-label">Consulta promedio</span>
        </div>
      </div>

      <div className="dashboard-content">
        {/* Panel de consulta actual o llamado */}
        <div className="current-consultation">
          <h3>Consulta Actual</h3>
          {currentPatient ? (
            <div className="current-patient-card">
              <div className="patient-info">
                <div className="patient-avatar large">
                  {currentPatient.patient.initials}
                </div>
                <div className="patient-details">
                  <span className="patient-name">{currentPatient.patient.name}</span>
                  <span className="appointment-time">
                    Cita: {formatTime12(currentPatient.appointmentTime)}
                  </span>
                  <span className="patient-status-badge in-consultation">En consulta</span>
                </div>
              </div>
              <div className="consultation-timer">
                <span className="timer-label">En consulta desde</span>
                <span className="timer-value">
                  {formatTime(currentPatient.joinedAt || new Date())}
                </span>
              </div>

              {/* Alergias registradas del paciente */}
              {userRole !== 'assistant' && currentPatientHistory?.allergies?.length > 0 && (
                <div className="current-patient-allergies-box">
                  <strong>Alergias del paciente:</strong>{' '}
                  {currentPatientHistory.allergies.map(a => `${a.allergen}${a.severity ? ` (${a.severity}${a.reaction ? `: ${a.reaction}` : ''})` : ''}`).join(', ')}
                </div>
              )}

              {/* Consultas anteriores (Expediente mínimo) */}
              {userRole !== 'assistant' && (
              <div className="current-patient-history-drawer">
                <button
                  type="button"
                  className="btn-history-toggle"
                  onClick={() => setShowPastConsultations(!showPastConsultations)}
                >
                  <span>Consultas anteriores con este paciente {currentPatientHistory ? `(${currentPatientHistory.history?.length || 0})` : ''}</span>
                  <span>{showPastConsultations ? '▲ Ocultar' : '▼ Ver'}</span>
                </button>

                {showPastConsultations && (
                  <div className="past-consultations-panel">
                    {loadingCurrentHistory ? (
                      <p className="history-msg">Cargando consultas anteriores...</p>
                    ) : !currentPatientHistory || currentPatientHistory.history?.length === 0 ? (
                      <p className="history-msg empty">Primera consulta con este paciente</p>
                    ) : (
                      <div className="past-consultations-list">
                        {currentPatientHistory.history.map((past) => (
                          <div key={past.id} className="past-consultation-item">
                            <div className="past-consultation-top">
                              <strong>{past.appointmentDate} · {formatTime12(past.appointmentTime)}</strong>
                              <span className="past-reason">{past.reasonForVisit || 'Consulta general'}</span>
                            </div>
                            {past.diagnosis && (
                              <div className="past-field">
                                <span className="field-lbl">Diagnóstico:</span> {past.diagnosis}
                              </div>
                            )}
                            {past.doctorNotes && (
                              <div className="past-field">
                                <span className="field-lbl">Notas:</span> {past.doctorNotes}
                              </div>
                            )}
                            {past.prescriptions?.length > 0 && (
                              <div className="past-prescriptions-wrap">
                                <span className="field-lbl">Récipes:</span>
                                {past.prescriptions.map((pr) => (
                                  <div key={pr.id} className="past-prescription-chip">
                                    <span>{pr.verificationCode} ({pr.items?.map(i => i.medication).join(', ')})</span>
                                    {onDownloadPrescriptionPdf && (
                                      <button
                                        type="button"
                                        className="btn-mini-pdf"
                                        onClick={() => onDownloadPrescriptionPdf(pr.id)}
                                      >
                                        PDF
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}

              {userRole !== 'assistant' && (
                <button
                  type="button"
                  className="btn btn-success btn-end-consultation"
                  onClick={() => onEndConsultation(currentPatient.id, currentPatient.appointmentId || currentPatient.appointment?.id)}
                  disabled={actionLoading}
                >
                  Finalizar Consulta
                </button>
              )}
            </div>
          ) : calledPatient ? (
            <div className="called-patient-card">
              <div className="patient-info">
                <div className="patient-avatar large called">
                  {calledPatient.patient.initials}
                </div>
                <div className="patient-details">
                  <span className="patient-name">{calledPatient.patient.name}</span>
                  <span className="status-called">Paciente llamado al consultorio</span>
                  {calledPatient.isCheckedIn && <span className="text-sm font-semibold text-emerald-700">El paciente avisó: ya va</span>}
                  <span className="appointment-time">Cita: {formatTime12(calledPatient.appointmentTime)}</span>
                  {/* Regla de la sala (13/12): tras 10 min llamado sin entrar, se sugiere qué hacer */}
                  {calledPatient.calledAt && Date.now() - new Date(calledPatient.calledAt).getTime() > 10 * 60 * 1000 && (
                    <span className="text-sm font-semibold text-amber-700">Lleva más de 10 min llamado. Si no llega, puedes marcarlo como No asistió.</span>
                  )}
                </div>
              </div>
              <div className="called-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onStartConsultation(calledPatient.id, calledPatient.appointmentId || calledPatient.appointment?.id)}
                  disabled={actionLoading || !!currentPatient}
                >
                  Iniciar Consulta
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => onMarkNoShow(calledPatient.id)}
                  disabled={actionLoading}
                >
                  No asistió
                </button>
              </div>
            </div>
          ) : (
            <div className="no-patient">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p>No hay paciente en consulta actualmente</p>
              {waitingPatients.length > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onCallNext}
                  disabled={actionLoading}
                >
                  Llamar siguiente paciente
                </button>
              )}
            </div>
          )}
        </div>

        {/* Cola de espera con botones por fila */}
        <div className="waiting-queue">
          <div className="queue-header">
            <h3>Turnos de Hoy</h3>
            <span className="queue-count">{activeQueue.length} paciente{activeQueue.length !== 1 ? 's' : ''}</span>
          </div>

          {activeQueue.length === 0 ? (
            <div className="empty-queue">
              <p>No hay pacientes en la cola para hoy</p>
            </div>
          ) : (
            <div className="queue-list">
              {activeQueue.map((patient) => {
                const isCurrent = patient.status === 'in_consultation';
                const isCalled = patient.status === 'called';

                return (
                  <div key={patient.id} className={`queue-item status-${patient.status} ${isCurrent ? 'active' : ''}`}>
                    <div className="queue-position">{isCurrent ? 'En consulta' : `#${patient.position}`}</div>
                    <div className="patient-avatar">
                      {patient.patient.initials}
                    </div>
                    <div className="patient-info">
                      <span className="patient-name">{patient.patient.name}</span>
                      <span className="appointment-time">{formatTime12(patient.appointmentTime)}</span>
                    </div>
                    <div className="queue-status">
                      {getPatientStatusBadge(patient.status)}
                      {isOverdue(patient) && (
                        <span className="block text-xs font-semibold text-amber-700">Hora pasada, no ha llegado</span>
                      )}
                    </div>
                    {patient.estimatedWaitMinutes > 0 && (
                    <div className="queue-wait-time">
                      <span className="wait-label">Espera</span>
                      <span className="wait-value">{patient.estimatedWaitMinutes} min</span>
                    </div>
                    )}

                    {/* B2: Botones por fila según estado */}
                    <div className="queue-actions">
                      {/* Estado: Agendado, En cola, Llegó */}
                      {['scheduled', 'waiting', 'en_route', 'checked_in'].includes(patient.status) && (
                        <>
                          {onPhysicalCheckIn && ['scheduled', 'waiting', 'en_route'].includes(patient.status) && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success"
                              onClick={() => onPhysicalCheckIn(patient.id)}
                              disabled={actionLoading}
                              title="Marcar llegada física del paciente"
                            >
                              Llegó
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => onCallPatient(patient.id)}
                            disabled={actionLoading || !!currentPatient || !!calledPatient}
                            title="Llamar a este paciente"
                          >
                            Llamar
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => onMarkNoShow(patient.id)}
                            disabled={actionLoading}
                            title="Marcar no asistió"
                          >
                            No asistió
                          </button>
                        </>
                      )}

                      {/* Estado: Llamado */}
                      {isCalled && (
                        <>
                          {userRole !== 'assistant' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => onStartConsultation(patient.id, patient.appointmentId || patient.appointment?.id)}
                              disabled={actionLoading || !!currentPatient}
                              title={currentPatient ? 'Finaliza la consulta actual antes de iniciar otra' : undefined}
                            >
                              Iniciar consulta
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => onMarkNoShow(patient.id)}
                            disabled={actionLoading}
                          >
                            No asistió
                          </button>
                        </>
                      )}

                      {/* Estado: En consulta */}
                      {isCurrent && userRole !== 'assistant' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          onClick={() => onEndConsultation(patient.id, patient.appointmentId || patient.appointment?.id)}
                          disabled={actionLoading}
                        >
                          Finalizar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DoctorQueueDashboard;
