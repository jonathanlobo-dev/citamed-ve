/**
 * DoctorQueueDashboard - CITAMED.VE
 * M03 - Sala de Espera Virtual
 *
 * Dashboard del doctor para manejar la cola en tiempo real
 */

import { useState, useEffect } from 'react';
import './DoctorQueueDashboard.css';
import { Megaphone } from 'lucide-react';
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
  const [openRowId, setOpenRowId] = useState(null);

  useEffect(() => {
    const inConsultation = queue.find(p => p.status === 'in_consultation');
    setCurrentPatient(inConsultation || null);
  }, [queue]);

  const activeQueue = queue.filter(p => ['scheduled', 'waiting', 'en_route', 'checked_in', 'called', 'in_consultation'].includes(p.status));
  // El botón grande llama por nombre al primero de la lista (el mismo orden que ve el médico)
  const nextUp = activeQueue.find(p => ['scheduled', 'waiting', 'en_route', 'checked_in'].includes(p.status)) || null;
  const calledPatient = queue.find(p => p.status === 'called');

  // Contadores por estado
  const patientsPresent = queue.filter(p => p.status === 'checked_in').length;
  const patientsOnTheWay = queue.filter(p => ['scheduled', 'waiting', 'en_route'].includes(p.status)).length;

  // B2: Chips de estado (Agendado, En cola, Llegó, Llamado, En consulta)
  const getPatientStatusBadge = (status) => {
    switch (status) {
      case 'scheduled':
        return <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600">En camino</span>;
      case 'waiting':
        return <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600">En camino</span>;
      case 'en_route':
        return <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600">En camino</span>;
      case 'checked_in':
        return <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">Llegó</span>;
      case 'called':
        return <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">Llamado</span>;
      case 'in_consultation':
        return <span className="shrink-0 rounded-full bg-[#E6F4F1] px-3 py-1 text-sm font-semibold text-[#0F766E]">En consulta</span>;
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
      {/* Franja azul (diseño REV1 de Nacho, pantalla 22): estado del médico, cuántos llegaron y un solo botón grande */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white mb-4">
        <div className="max-w-3xl mx-auto px-5 pt-6 pb-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#00BFA6]">Sala de espera de hoy</p>
          {userRole !== 'assistant' ? (
            <button
              type="button"
              onClick={isOnline ? onGoOffline : onGoOnline}
              disabled={actionLoading}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${isOnline ? 'bg-emerald-400/15 text-emerald-300' : 'bg-amber-100 text-amber-900'}`}
            >
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-amber-500'}`} />
              {isOnline ? 'Atendiendo' : 'En pausa · tocar para atender'}
            </button>
          ) : (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${isOnline ? 'bg-emerald-400/15 text-emerald-300' : 'bg-amber-100 text-amber-900'}`}>
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-amber-500'}`} />
              {isOnline ? 'Atendiendo' : 'En pausa'}
            </span>
          )}
        </div>
        <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold">
          {patientsPresent} {patientsPresent === 1 ? 'llegó' : 'llegaron'} · {patientsOnTheWay} en camino
        </h2>
        <button
          type="button"
          onClick={() => (nextUp && onCallPatient ? onCallPatient(nextUp.id) : onCallNext())}
          disabled={actionLoading || !!currentPatient || !!calledPatient || !nextUp}
          className="mt-4 w-full flex items-center justify-center gap-2 rounded-2xl bg-[#0F766E] hover:bg-[#0B5F59] disabled:bg-white/10 disabled:text-white/50 py-4 text-lg font-bold transition-colors"
        >
          <Megaphone className="w-5 h-5" />
          {nextUp ? `Llamar a ${nextUp.patient?.name || 'el siguiente'}` : currentPatient ? 'Hay un paciente en consulta' : calledPatient ? 'Esperando al paciente llamado' : 'Nadie en espera'}
        </button>
        {(stats.completedToday > 0) && <p className="mt-3 text-sm text-white/70">{stats.completedToday} {stats.completedToday === 1 ? 'atendido' : 'atendidos'} hoy</p>}
        </div>
      </section>

      <div className="dashboard-content max-w-3xl mx-auto px-5">
        {/* Panel de consulta actual o llamado: solo aparece si hay alguien llamado o en consulta */}
        {(currentPatient || calledPatient) && (
        <div className="current-consultation">
          <h3>Consulta actual</h3>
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
                  Finalizar consulta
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
                  Iniciar consulta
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
          ) : null}
        </div>
        )}

        {/* Cola de espera con botones por fila */}
        <div className="waiting-queue">
          <div className="queue-header">
            <h3>Turnos de hoy</h3>
            <span className="queue-count">{activeQueue.length} paciente{activeQueue.length !== 1 ? 's' : ''}</span>
          </div>

          {activeQueue.length === 0 ? (
            <div className="empty-queue">
              <p>No hay pacientes en la cola para hoy</p>
            </div>
          ) : (
            <div className="space-y-2">
              {activeQueue.map((patient, index) => {
                const isCurrent = patient.status === 'in_consultation';
                const isCalled = patient.status === 'called';

                return (
                  <div key={patient.id} className={`rounded-2xl bg-white shadow-sm px-4 py-3 ${isCurrent ? 'ring-2 ring-[#0F766E]' : ''}`}>
                    {/* Fila compacta: se toca para ver las acciones (diseño REV1 de Nacho) */}
                    <button
                      type="button"
                      onClick={() => setOpenRowId(openRowId === patient.id ? null : patient.id)}
                      aria-expanded={openRowId === patient.id}
                      className="w-full flex items-center gap-3 text-left"
                    >
                      <span className="w-6 text-center text-lg font-extrabold text-[#0F766E]">{isCurrent ? '•' : index + 1}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-bold text-[#0B2D4A] break-words">{patient.patient.name}</span>
                        <span className="block text-sm text-slate-500">
                          Cita {formatTime12(patient.appointmentTime)} · espera {patient.estimatedWaitMinutes || 0} min
                        </span>
                        {isOverdue(patient) && <span className="block text-xs font-semibold text-amber-700">Hora pasada, no ha llegado</span>}
                      </span>
                      {getPatientStatusBadge(patient.status)}
                    </button>

                    {/* B2: Botones por fila según estado, solo con la fila abierta */}
                    {openRowId === patient.id && (
                    <div className="mt-2 flex flex-wrap gap-2 pl-9 queue-actions">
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
                    )}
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
