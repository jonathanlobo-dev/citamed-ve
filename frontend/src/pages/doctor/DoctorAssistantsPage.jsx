/**
 * DoctorAssistantsPage.jsx - CITAMED.VE
 * Página para el médico: gestión e invitación de asistentes y control de permisos
 */

import { confirmar } from '../../components/common/confirmar';
import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Mail,
  Phone,
  Calendar,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Lock,
  Trash2,
  Loader2,
  Clock,
  Copy,
  Send,
  MessageCircle
} from 'lucide-react';
import Navbar from '../../components/common/Navbar/Navbar';
import PlanFeatureGate from '../../components/common/PlanFeatureGate';
import SideDrawer from '../../components/common/SideDrawer/SideDrawer';
import assistantService from '../../services/assistantService';
import toast from 'react-hot-toast';

function DoctorAssistantsContent() {
  const [loading, setLoading] = useState(true);
  const [assistants, setAssistants] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  // Formulario de invitación
  const [formData, setFormData] = useState({
    email: '',
    firstName: '',
    lastName: '',
    canAgenda: true,
    canPayments: true,
    canVoidReceipts: false
  });

  const fetchAssistants = useCallback(async () => {
    try {
      const res = await assistantService.getMyAssistants();
      setAssistants(res.data || []);
    } catch (err) {
      console.error('Error al cargar asistentes:', err);
      toast.error('No se pudo cargar la lista de asistentes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAssistants();
  }, [fetchAssistants]);

  // Formato seguro de fecha (YYYY-MM-DD o ISO a DD/MM/YYYY)
  const formatDateSafe = (isoStr) => {
    if (!isoStr) return '';
    try {
      const datePart = String(isoStr).split('T')[0];
      const [y, m, d] = datePart.split('-');
      if (y && m && d) return `${d}/${m}/${y}`;
      return datePart;
    } catch {
      return String(isoStr);
    }
  };

  const handleOpenDrawer = () => {
    setFormData({
      email: '',
      firstName: '',
      lastName: '',
      canAgenda: true,
      canPayments: true,
      canVoidReceipts: false
    });
    setDrawerOpen(true);
  };

  // Última invitación creada o reenviada: se muestra el enlace por si el correo no llega
  const [lastInvite, setLastInvite] = useState(null);
  const [resendingId, setResendingId] = useState(null);

  const handleResend = async (link) => {
    setResendingId(link.id);
    try {
      const res = await assistantService.resendInvite(link.id);
      setLastInvite({ email: link.assistant?.email, ...(res.invite || {}) });
      toast.success(res.message || 'Invitación reenviada');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo reenviar la invitación');
    } finally {
      setResendingId(null);
    }
  };

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(lastInvite.inviteUrl);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };

  const whatsappInviteUrl = (invite) =>
    `https://wa.me/?text=${encodeURIComponent(`Hola, te invité a ser mi asistente en CitaMed. Entra aquí para activar tu cuenta: ${invite.inviteUrl}`)}`;

  const handleSubmitInvite = async (e) => {
    e.preventDefault();
    if (!formData.email.trim()) {
      toast.error('Por favor introduce el correo de la asistente');
      return;
    }

    setSubmitting(true);
    try {
      const res = await assistantService.inviteAssistant({
        email: formData.email.trim(),
        firstName: formData.firstName.trim() || undefined,
        lastName: formData.lastName.trim() || undefined,
        permissions: {
          canAgenda: formData.canAgenda,
          canPayments: formData.canPayments,
          canVoidReceipts: formData.canVoidReceipts
        }
      });

      setLastInvite({ email: formData.email.trim(), ...(res.invite || {}) });
      toast.success(res.message || 'Invitación creada');
      setDrawerOpen(false);
      await fetchAssistants();
    } catch (err) {
      console.error('Error al invitar asistente:', err);
      toast.error(err.response?.data?.message || 'Error al enviar la invitación');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePermission = async (link, field, currentValue) => {
    const newValue = !currentValue;
    const newPerms = {
      canAgenda: field === 'canAgenda' ? newValue : link.canAgenda,
      canPayments: field === 'canPayments' ? newValue : link.canPayments,
      canVoidReceipts: field === 'canVoidReceipts' ? newValue : link.canVoidReceipts
    };

    // Si apaga pagos, automáticamente apaga anular recibos
    if (field === 'canPayments' && !newValue) {
      newPerms.canVoidReceipts = false;
    }

    setUpdatingId(link.id);
    try {
      await assistantService.updatePermissions(link.id, newPerms);
      toast.success('Permisos actualizados');
      // Actualizar estado local
      setAssistants((prev) =>
        prev.map((item) => (item.id === link.id ? { ...item, ...newPerms } : item))
      );
    } catch (err) {
      console.error('Error al actualizar permisos:', err);
      toast.error(err.response?.data?.message || 'No se pudieron actualizar los permisos');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRevoke = async (link) => {
    const name = link.assistant
      ? `${link.assistant.firstName || ''} ${link.assistant.lastName || ''}`.trim()
      : 'esta asistente';

    if (!(await confirmar({ titulo: 'Quitar acceso', mensaje: `¿Seguro que deseas quitarle el acceso a ${name}? Ya no tendrá acceso a tu agenda ni cobros.`, aceptar: 'Quitar acceso', peligro: true }))) {
      return;
    }

    setUpdatingId(link.id);
    try {
      await assistantService.revokeAssistant(link.id);
      toast.success('Asistente desvinculada');
      await fetchAssistants();
    } catch (err) {
      console.error('Error al desvincular asistente:', err);
      toast.error(err.response?.data?.message || 'Error al desvincular asistente');
    } finally {
      setUpdatingId(null);
    }
  };

  const activeOrPending = assistants.filter((a) => a.status !== 'revoked');
  const revoked = assistants.filter((a) => a.status === 'revoked');

  return (
    <div className="min-h-screen bg-[#F2F6F8] text-slate-900 pb-16">
      <Navbar />

      {/* Franja azul (diseño REV1 de Nacho, pantalla 30): el beneficio y un botón grande */}
      <section className="bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white">
        <div className="max-w-3xl mx-auto px-5 pt-6 pb-6">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#00BFA6]">Mi asistente</p>
          <h1 className="mt-1 text-3xl font-extrabold leading-tight">Delega la agenda y los cobros</h1>
          <p className="mt-2 text-white/75">Tu asistente nunca ve información clínica.</p>
          <button
            type="button"
            onClick={handleOpenDrawer}
            className="mt-4 w-full rounded-2xl bg-[#0F766E] py-3.5 font-bold hover:bg-[#0B5F59]"
          >
            + Invitar asistente
          </button>
        </div>
      </section>

      <main className="max-w-3xl mx-auto px-5 pt-5">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-600">Cargando asistentes...</p>
          </div>
        ) : assistants.length === 0 ? (
          /* ESTADO VACÍO */
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-xs max-w-lg mx-auto">
            <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mx-auto mb-4">
              <Users className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-slate-900 text-base mb-1">
              Aún no tienes asistentes vinculadas
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed mb-6">
              Invita a tu secretaria para que gestione tu agenda y valide cobros en tu nombre,
              manteniendo tus historias clínicas totalmente privadas.
            </p>
            <button
              type="button"
              onClick={handleOpenDrawer}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark text-white font-semibold text-xs rounded-xl transition shadow-xs"
            >
              <UserPlus className="w-4 h-4" />
              <span>Invitar mi primera asistente</span>
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Enlace de la última invitación (por si el correo no llega) */}
            {lastInvite?.inviteUrl && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 space-y-2">
                <p className="font-semibold flex items-center gap-2">
                  <Mail className="w-4 h-4" />
                  {lastInvite.emailSent
                    ? `Le enviamos la invitación por correo a ${lastInvite.email}.`
                    : `No pudimos enviar el correo a ${lastInvite.email}. Compártele este enlace:`}
                </p>
                <p className="text-xs text-slate-800">
                  {lastInvite.needsActivation
                    ? 'Con este enlace define su contraseña y queda vinculada a ti. Vence en 7 días.'
                    : 'Ya tiene cuenta: con este enlace inicia sesión y acepta la invitación.'}
                </p>
                <code className="block text-xs bg-white border border-slate-200 rounded px-2 py-1 break-all">{lastInvite.inviteUrl}</code>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={copyInviteLink} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-100">
                    <Copy className="w-3.5 h-3.5" /> Copiar enlace
                  </button>
                  <a href={whatsappInviteUrl(lastInvite)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700">
                    <MessageCircle className="w-3.5 h-3.5" /> Enviar por WhatsApp
                  </a>
                  <button type="button" onClick={() => setLastInvite(null)} className="px-3 py-1.5 text-xs text-slate-800 hover:underline">
                    Cerrar
                  </button>
                </div>
              </div>
            )}

            {/* ASISTENTES ACTIVAS Y PENDIENTES */}
            <div className="space-y-4">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                Asistentes vinculadas ({activeOrPending.length})
              </h2>

              {activeOrPending.map((link) => {
                const asst = link.assistant || {};
                const fullName = `${asst.firstName || ''} ${asst.lastName || ''}`.trim() || 'Sin nombre asignado';
                const isPending = link.status === 'pending';
                const isUpdating = updatingId === link.id;

                const permRows = [
                  ['canAgenda', 'Manejar agenda y sala', false],
                  ['canPayments', 'Registrar cobros', false],
                  ['canVoidReceipts', 'Anular recibos', !link.canPayments]
                ];
                return (
                  <div key={link.id} className="bg-white rounded-2xl shadow-sm p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-lg font-extrabold text-[#0B2D4A]">{fullName}</h3>
                        <p className="text-sm text-slate-500">
                          {link.invitedAt ? `Invitada el ${formatDateSafe(link.invitedAt)}` : asst.email}
                        </p>
                      </div>
                      {isPending ? (
                        <span className="shrink-0 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">Invitación pendiente</span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">Activa</span>
                      )}
                    </div>
                    <p className="mt-3 text-sm font-bold text-[#0B2D4A]">Puede:</p>
                    <ul className="mt-1 divide-y divide-slate-100 border-t border-slate-100">
                      {permRows.map(([field, label, locked]) => (
                        <li key={field}>
                          <label
                            className={`flex items-center justify-between gap-3 py-3 text-sm select-none ${locked ? 'text-slate-400 cursor-not-allowed' : 'text-slate-700 cursor-pointer'}`}
                            title={locked ? 'Activa primero los cobros' : undefined}
                          >
                            <span>{label}</span>
                            <input
                              type="checkbox"
                              disabled={isUpdating || locked}
                              checked={!!link[field]}
                              onChange={() => handleTogglePermission(link, field, link[field])}
                              className="cm-switch"
                            />
                          </label>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 flex flex-wrap items-center gap-4">
                      {isPending && (
                        <button
                          type="button"
                          disabled={resendingId === link.id}
                          onClick={() => handleResend(link)}
                          className="text-sm font-bold text-[#0F766E] hover:underline"
                        >
                          {resendingId === link.id ? 'Reenviando...' : 'Reenviar invitación'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleRevoke(link)}
                        className="text-sm font-bold text-red-600 hover:underline"
                      >
                        Quitar acceso
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ASISTENTES DESVINCULADAS (HISTÓRICO) */}
            {revoked.length > 0 && (
              <div className="space-y-3 pt-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide">
                  Historial de asistentes desvinculadas ({revoked.length})
                </h3>
                <div className="space-y-2">
                  {revoked.map((link) => {
                    const asst = link.assistant || {};
                    const fullName = `${asst.firstName || ''} ${asst.lastName || ''}`.trim() || asst.email;

                    return (
                      <div
                        key={link.id}
                        className="bg-white/60 border border-slate-200/60 rounded-xl p-3.5 text-xs text-slate-500 flex items-center justify-between"
                      >
                        <div>
                          <span className="font-semibold text-slate-700 mr-2">{fullName}</span>
                          <span>{asst.email}</span>
                        </div>
                        <span className="text-slate-400 text-[11px]">
                          Desvinculada: {formatDateSafe(link.revokedAt)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* PANEL LATERAL PARA INVITAR ASISTENTE */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Invitar Asistente"
      >
        <form onSubmit={handleSubmitInvite} className="space-y-5 p-4 sm:p-6 text-xs sm:text-sm">
          <p className="text-slate-600 leading-relaxed text-xs">
            Introduce el correo de tu secretaria o asistente. Si ya tiene cuenta en CitaMed, recibirá la invitación de inmediato. Si es nueva, se le enviará un correo para activar su acceso.
          </p>

          {/* Correo */}
          <div>
            <label className="block font-bold text-slate-800 text-xs mb-1.5">
              Correo electrónico <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              required
              placeholder="asistente@ejemplo.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
            />
          </div>

          {/* Nombre y Apellido */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-800 text-xs mb-1.5">
                Nombre (opcional)
              </label>
              <input
                type="text"
                placeholder="María"
                value={formData.firstName}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-800 text-xs mb-1.5">
                Apellido (opcional)
              </label>
              <input
                type="text"
                placeholder="Pérez"
                value={formData.lastName}
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>
          </div>

          {/* Interruptores de Permisos Iniciales */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <span className="block font-bold text-slate-900 text-xs">
              Permisos que deseas otorgar:
            </span>

            {/* Agenda */}
            <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100/70 transition">
              <input
                type="checkbox"
                checked={formData.canAgenda}
                onChange={(e) => setFormData({ ...formData, canAgenda: e.target.checked })}
                className="cm-switch mt-0.5"
              />
              <div>
                <span className="block font-bold text-slate-900 text-xs">
                  Agenda y sala de espera
                </span>
                <span className="text-[11px] text-slate-500">
                  Ver citas, confirmar o cancelar turnos, llamar pacientes y registrar su llegada.
                </span>
              </div>
            </label>

            {/* Cobros */}
            <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100/70 transition">
              <input
                type="checkbox"
                checked={formData.canPayments}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setFormData({
                    ...formData,
                    canPayments: checked,
                    canVoidReceipts: checked ? formData.canVoidReceipts : false
                  });
                }}
                className="cm-switch mt-0.5"
              />
              <div>
                <span className="block font-bold text-slate-900 text-xs">
                  Cobros y Validación de Pagos
                </span>
                <span className="text-[11px] text-slate-500">
                  Validar pagos móviles o transferencias, registrar pagos en efectivo y emitir recibos.
                </span>
              </div>
            </label>

            {/* Anular recibos */}
            <label
              className={`flex items-start gap-3 p-3 rounded-xl border transition ${
                formData.canPayments
                  ? 'bg-slate-50 border-slate-200 cursor-pointer hover:bg-slate-100/70'
                  : 'bg-slate-100/50 border-slate-200 opacity-60 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!formData.canPayments}
                checked={formData.canVoidReceipts}
                onChange={(e) =>
                  setFormData({ ...formData, canVoidReceipts: e.target.checked })
                }
                className="cm-switch mt-0.5"
              />
              <div>
                <span className="block font-bold text-slate-900 text-xs">
                  Anular Recibos Emitidos
                </span>
                <span className="text-[11px] text-slate-500">
                  Permite anular un recibo previamente emitido en caso de error o corrección.
                </span>
              </div>
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setDrawerOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-xl"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-primary hover:bg-primary-dark rounded-xl shadow-xs transition disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Enviar invitación</span>
                </>
              )}
            </button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}

// Mi asistente es del plan Pro (con los límites encendidos): por enlace directo se muestra el aviso de plan
export default function DoctorAssistantsPage() {
  return (
    <PlanFeatureGate feature="assistant" title="Mi asistente">
      <DoctorAssistantsContent />
    </PlanFeatureGate>
  );
}
