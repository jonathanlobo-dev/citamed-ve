/**
 * AssistantPortalPage.jsx - CITAMED.VE
 * Portal principal de la asistente (/asistente)
 * Visualización de invitaciones pendientes, selector de médico activo y accesos permitidos
 */

import { confirmar } from '../../components/common/confirmar';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  XCircle,
  UserCheck,
  Stethoscope,
  MapPin,
  ArrowRight,
  Lock,
  Loader2,
  Armchair,
  Check,
  ChevronRight
} from 'lucide-react';
import Navbar from '../../components/common/Navbar/Navbar';
import assistantService from '../../services/assistantService';
import toast from 'react-hot-toast';
import { doctorTitle } from '../../utils/doctorTitle';
import api from '../../services/api';
import { planBlockText } from '../../utils/assistantPlan';

export default function AssistantPortalPage({ planBlocked = false }) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [links, setLinks] = useState([]);
  const [activeDoctorId, setActiveDoctorId] = useState(
    localStorage.getItem('citamed_acting_doctor_id') || ''
  );
  const [actionLoading, setActionLoading] = useState(false);

  const fetchDoctors = useCallback(async () => {
    try {
      const res = await assistantService.getMyDoctors();
      const all = res.data || [];
      setLinks(all);

      const active = all.filter((l) => l.status === 'active');
      const savedId = localStorage.getItem('citamed_acting_doctor_id');
      const matched = active.find((l) => String(l.doctorId) === String(savedId));

      if (matched) {
        setActiveDoctorId(String(matched.doctorId));
      } else if (active.length > 0) {
        setActiveDoctorId(String(active[0].doctorId));
        localStorage.setItem('citamed_acting_doctor_id', String(active[0].doctorId));
        localStorage.setItem(
          'citamed_acting_doctor_permissions',
          JSON.stringify({
            canAgenda: active[0].canAgenda,
            canPayments: active[0].canPayments,
            canVoidReceipts: active[0].canVoidReceipts
          })
        );
      } else {
        setActiveDoctorId('');
        localStorage.removeItem('citamed_acting_doctor_id');
        localStorage.removeItem('citamed_acting_doctor_permissions');
      }
    } catch (err) {
      console.error('Error al cargar médicos de la asistente:', err);
      toast.error('No se pudieron cargar tus vinculaciones médicas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  const activeLinks = links.filter((l) => l.status === 'active');
  const pendingLinks = links.filter((l) => l.status === 'pending');

  const currentActiveLink = activeLinks.find(
    (l) => String(l.doctorId) === String(activeDoctorId)
  );

  // Cómo va el día del médico (solo lo que sus permisos dejan ver)
  const [dayStats, setDayStats] = useState({ total: null, arrived: null, pendingToArrive: 0, pendingPayments: 0 });
  const canAgendaNow = !!currentActiveLink?.canAgenda;
  const canPaymentsNow = !!currentActiveLink?.canPayments;
  useEffect(() => {
    if (!activeDoctorId || planBlocked) return undefined;
    let alive = true;
    if (canAgendaNow) {
      // silentPlanError: si el plan del médico no incluye algo, el panel solo omite la cifra
      api.get('/appointments/doctor/today', { silentPlanError: true })
        .then((res) => {
          if (!alive) return;
          const list = (res?.data?.data || []).filter((a) => !String(a.status).startsWith('cancelled') && a.status !== 'rescheduled');
          const waiting = list.filter((a) => ['pending', 'confirmed', 'scheduled'].includes(a.status)).length;
          setDayStats((d) => ({ ...d, total: list.length, pendingToArrive: waiting }));
        })
        .catch(() => {});
      api.get('/waiting-room/queue', { silentPlanError: true })
        .then((res) => { if (alive) setDayStats((d) => ({ ...d, arrived: (res.data?.data?.queue || []).filter((q) => q.status === 'checked_in').length })); })
        .catch(() => {});
    }
    if (canPaymentsNow) {
      api.get('/payments/pending', { silentPlanError: true })
        .then((res) => { if (alive && res?.data?.success) setDayStats((d) => ({ ...d, pendingPayments: (res.data.data || []).length })); })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [activeDoctorId, canAgendaNow, canPaymentsNow, planBlocked]);

  // Cambiar de médico: se guarda y se recarga para que todo use el nuevo médico
  const switchDoctor = (doctorId) => {
    const link = activeLinks.find((l) => String(l.doctorId) === String(doctorId));
    if (!link || String(doctorId) === String(activeDoctorId)) return;
    localStorage.setItem('citamed_acting_doctor_id', String(doctorId));
    localStorage.setItem('citamed_acting_doctor_permissions', JSON.stringify({
      canAgenda: link.canAgenda, canPayments: link.canPayments, canVoidReceipts: link.canVoidReceipts
    }));
    window.location.reload();
  };

  const handleAcceptInvitation = async (linkId) => {
    setActionLoading(true);
    try {
      await assistantService.acceptInvitation(linkId);
      toast.success('Invitación aceptada');
      await fetchDoctors();
      // Recargar para sincronizar cabeceras y banner
      window.location.reload();
    } catch (err) {
      console.error('Error al aceptar invitación:', err);
      toast.error(err.response?.data?.message || 'No se pudo aceptar la invitación');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeclineInvitation = async (linkId) => {
    if (!(await confirmar({ mensaje: '¿Seguro que deseas rechazar esta invitación?', aceptar: 'Rechazar', peligro: true }))) return;

    setActionLoading(true);
    try {
      await assistantService.declineInvitation(linkId);
      toast.success('Invitación rechazada');
      await fetchDoctors();
    } catch (err) {
      console.error('Error al rechazar invitación:', err);
      toast.error(err.response?.data?.message || 'No se pudo rechazar la invitación');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F2F6F8] text-slate-900 pb-16">
      <Navbar />

      {/* Franja azul (diseño REV1 de Nacho, pantalla 31): para quién trabaja y cómo va el día */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-6 pb-6">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#00BFA6]">
            {currentActiveLink ? 'Trabajando para' : 'Panel de asistente'}
          </p>
          <h1 className="mt-1 text-3xl font-extrabold leading-tight">
            {currentActiveLink
              ? `${doctorTitle(currentActiveLink.doctor?.gender)} ${currentActiveLink.doctor?.firstName || ''} ${currentActiveLink.doctor?.lastName || ''}`.trim()
              : 'Agenda, sala y cobros de tu médico'}
          </h1>
          {activeLinks.length > 1 && (
            <select
              aria-label="Cambiar de médico"
              value={activeDoctorId}
              onChange={(e) => switchDoctor(e.target.value)}
              className="mt-3 w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-sm font-semibold text-white"
            >
              {activeLinks.map((l) => (
                <option key={l.doctorId} value={String(l.doctorId)} className="text-slate-900">
                  {doctorTitle(l.doctor?.gender)} {l.doctor?.firstName} {l.doctor?.lastName}
                </option>
              ))}
            </select>
          )}
          {currentActiveLink && dayStats.total !== null && (
            <p className="mt-2 text-white/75">
              Hoy: {dayStats.total === 1 ? '1 cita' : `${dayStats.total} citas`}
              {dayStats.arrived !== null && ` · ${dayStats.arrived === 1 ? '1 ya llegó' : `${dayStats.arrived} ya llegaron`}`}
            </p>
          )}
          {currentActiveLink && !planBlocked && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {currentActiveLink.canAgenda && <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">✓ Agenda y sala</span>}
              {currentActiveLink.canPayments && <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">✓ Cobros</span>}
              {currentActiveLink.canVoidReceipts && <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">✓ Anular recibos</span>}
            </div>
          )}
        </div>
      </section>

      <main className="max-w-3xl mx-auto px-5 pt-5">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-600">Cargando tus vinculaciones médicas...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* INVITACIONES PENDIENTES */}
            {pendingLinks.length > 0 && (
              <section className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5 sm:p-6 shadow-xs">
                <div className="flex items-center gap-2 mb-4">
                  <AlertCircle className="w-5 h-5 text-amber-600" />
                  <h2 className="text-base font-bold text-amber-900">
                    Invitaciones pendientes ({pendingLinks.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pendingLinks.map((link) => {
                    const doc = link.doctor || {};
                    const specialty = doc.doctorProfile?.specialty?.name;
                    const clinic = doc.doctorProfile?.clinicName;

                    return (
                      <div
                        key={link.id}
                        className="bg-white border border-amber-200 rounded-xl p-4 shadow-xs flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-bold text-slate-900 text-sm">
                                {doctorTitle(doc.gender)} {doc.firstName} {doc.lastName}
                              </h3>
                              {specialty && (
                                <p className="text-xs text-primary font-medium mt-0.5">
                                  {specialty}
                                </p>
                              )}
                              {clinic && (
                                <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>{clinic}</span>
                                </p>
                              )}
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                              Pendiente
                            </span>
                          </div>

                          {/* Permisos propuestos */}
                          <div className="mt-3 pt-3 border-t border-slate-100">
                            <span className="text-[11px] text-slate-500 block mb-1.5 font-medium">
                              Permisos que te otorga:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                  link.canAgenda
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-400'
                                }`}
                              >
                                {link.canAgenda ? '✓ Agenda y Sala' : '✕ Sin agenda'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                  link.canPayments
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-400'
                                }`}
                              >
                                {link.canPayments ? '✓ Cobros' : '✕ Sin cobros'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                  link.canVoidReceipts
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-400'
                                }`}
                              >
                                {link.canVoidReceipts ? '✓ Anular recibos' : '✕ Sin anulación'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Botones Aceptar / Rechazar */}
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleDeclineInvitation(link.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition"
                          >
                            Rechazar
                          </button>
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleAcceptInvitation(link.id)}
                            className="px-4 py-1.5 text-xs font-bold text-white bg-primary hover:bg-primary-dark rounded-lg transition shadow-xs"
                          >
                            Aceptar invitación
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ACCESOS: uno por tarjeta, con lo pendiente (sin correo ni teléfono del médico) */}
            {currentActiveLink && planBlocked ? (
              <div className="bg-white border border-amber-200 rounded-2xl p-6 text-center shadow-xs">
                <Lock className="w-8 h-8 mx-auto text-amber-600" />
                <h2 className="mt-3 font-extrabold text-[#0B2D4A]">Acceso en pausa</h2>
                <p className="mt-2 text-sm text-slate-600">{planBlockText(currentActiveLink.doctor)}</p>
              </div>
            ) : currentActiveLink ? (
              <div className="space-y-2">
                {[
                  {
                    key: 'sala', icon: Armchair, title: 'Sala de espera', to: '/medico/sala-espera', allowed: currentActiveLink.canAgenda,
                    text: dayStats.arrived !== null && dayStats.total !== null
                      ? `${dayStats.arrived === 1 ? '1 llegó' : `${dayStats.arrived} llegaron`} · ${Math.max(0, dayStats.pendingToArrive)} en camino`
                      : 'Llama pacientes y marca su llegada'
                  },
                  { key: 'agenda', icon: Calendar, title: 'Agenda', to: '/medico/agenda', allowed: currentActiveLink.canAgenda, text: 'Confirma, mueve o cancela citas' },
                  {
                    key: 'cobros', icon: Check, title: 'Cobros', to: '/medico/cobros', allowed: currentActiveLink.canPayments,
                    text: dayStats.pendingPayments ? (dayStats.pendingPayments === 1 ? '1 pago por validar' : `${dayStats.pendingPayments} pagos por validar`) : 'Valida pagos y emite recibos',
                    badge: dayStats.pendingPayments || 0
                  }
                ].map(({ key, icon: CardIcon, title, to, allowed, text, badge }) => (
                  <button
                    key={key}
                    type="button"
                    disabled={!allowed}
                    onClick={() => allowed && navigate(to)}
                    className="w-full rounded-2xl bg-white shadow-sm p-4 flex items-center gap-3 text-left disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-md transition"
                  >
                    <span className="w-11 h-11 shrink-0 rounded-xl bg-[#E6F4F1] flex items-center justify-center">
                      <CardIcon className="w-5 h-5 text-[#0F766E]" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-extrabold text-[#0B2D4A]">{title}</span>
                      <span className="block text-sm text-slate-500">{allowed ? text : 'No autorizado'}</span>
                    </span>
                    {allowed && badge > 0 ? (
                      <span className="min-w-[1.5rem] h-6 px-1.5 rounded-full bg-[#FF8A00] text-white text-xs font-bold flex items-center justify-center">{badge}</span>
                    ) : allowed ? (
                      <ChevronRight className="w-5 h-5 text-slate-400" />
                    ) : (
                      <Lock className="w-4 h-4 text-slate-400" />
                    )}
                  </button>
                ))}
              </div>
            ) : (
              /* ESTADO VACÍO: SIN MÉDICO ACTIVO */
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-xs max-w-lg mx-auto">
                <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mx-auto mb-4">
                  <Stethoscope className="w-7 h-7" />
                </div>
                <h3 className="font-bold text-slate-900 text-base mb-1">
                  Sin médicos vinculados todavía
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  Pídele al médico que te envíe una invitación desde su panel con tu correo electrónico.
                  Cuando la recibas, podrás aceptarla aquí para comenzar a colaborar.
                </p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
