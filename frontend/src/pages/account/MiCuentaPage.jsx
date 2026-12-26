/**
 * MiCuentaPage - CitaMed
 * Correo, clave y datos que identifican la cuenta. Los datos protegidos (nombre, cédula, MPPS)
 * no se editan solos: se pide el cambio con un motivo y lo decide un administrador.
 */

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Lock, ShieldCheck, Smartphone, User, LogOut, CheckCircle2, Clock, XCircle, ChevronRight, ChevronDown } from 'lucide-react';
import ScreenHero from '../../components/common/ScreenHero';
import sessionService from '../../services/sessionService';
import { plural } from '../../utils/plural';
import Navbar from '../../components/common/Navbar/Navbar';
import SideDrawer from '../../components/common/SideDrawer/SideDrawer';
import PasswordStrengthIndicator from '../../components/auth/PasswordStrengthIndicator';
import { useAuth } from '../../context/AuthContext';
import TwoFactorDrawer from '../../components/auth/TwoFactorDrawer';
import twoFactorService from '../../services/twoFactorService';
import accountService, { accountErrorMessage } from '../../services/accountService';

const PROFILE_LINK = {
  doctor: { to: '/medico/perfil/editar', label: 'Editar mi perfil profesional' },
  patient: { to: '/paciente/perfil/editar', label: 'Editar mi perfil' },
  provider: { to: '/proveedor/mi-empresa', label: 'Editar mi empresa' }
};

const STATUS_BADGE = {
  pending: { text: 'En revisión', cls: 'bg-amber-100 text-amber-800', Icon: Clock },
  approved: { text: 'Aprobada', cls: 'bg-emerald-100 text-emerald-800', Icon: CheckCircle2 },
  rejected: { text: 'Rechazada', cls: 'bg-red-100 text-red-800', Icon: XCircle }
};

const inputCls = 'w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none';
const primaryBtn = 'px-5 py-2.5 bg-primary text-white font-semibold rounded-xl hover:bg-primary/90 disabled:opacity-50 transition';
const ghostBtn = 'px-5 py-2.5 text-gray-700 font-medium rounded-xl border border-gray-300 hover:bg-gray-50 transition';

/** Fila de la lista de Mi cuenta (diseño REV1): ícono en cuadro turquesa claro, título, ayuda y flecha. */
function Row({ icon: Icon, title, hint, to, onClick, open }) {
  const body = (
    <>
      <span className="w-11 h-11 shrink-0 rounded-xl bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center"><Icon className="w-5 h-5" aria-hidden="true" /></span>
      <span className="flex-1 min-w-0">
        <span className="block font-bold text-[#0B2D4A]">{title}</span>
        <span className="block text-sm text-slate-500">{hint}</span>
      </span>
      {open ? <ChevronDown className="w-5 h-5 text-slate-400" aria-hidden="true" /> : <ChevronRight className="w-5 h-5 text-slate-400" aria-hidden="true" />}
    </>
  );
  const cls = 'w-full rounded-2xl bg-white p-4 shadow-sm flex items-center gap-4 text-left hover:shadow transition';
  return to ? <Link to={to} className={cls}>{body}</Link> : <button type="button" onClick={onClick} className={cls} aria-expanded={open}>{body}</button>;
}

function Field({ label, children, hint }) {
  return (
    <label className="block mb-4">
      <span className="block text-sm font-medium text-gray-700 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-gray-500 mt-1">{hint}</span>}
    </label>
  );
}

/* ---------- Cambiar correo (dos pasos: clave + correo nuevo, luego código) ---------- */
function EmailDrawer({ open, onClose, currentEmail, onChanged }) {
  const [step, setStep] = useState(1);
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setStep(1); setNewEmail(''); setPassword(''); setToken(''); setCode(''); setError(''); }
  }, [open]);

  const sendCode = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await accountService.requestEmailChange({ newEmail, currentPassword: password });
      setToken(r.token); setNewEmail(r.newEmail); setStep(2);
      toast.success('Te enviamos un código al correo nuevo');
    } catch (err) {
      setError(accountErrorMessage(err));
    } finally { setBusy(false); }
  };

  const confirm = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await accountService.confirmEmailChange({ token, code });
      toast.success('Tu correo fue actualizado');
      onChanged(r);
      onClose();
    } catch (err) {
      setError(accountErrorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="Cambiar correo"
      subtitle={`Correo actual: ${currentEmail}`}
      footer={
        <div className="flex justify-end gap-3">
          <button type="button" className={ghostBtn} onClick={onClose}>Cancelar</button>
          <button type="submit" form="form-email" className={primaryBtn} disabled={busy}>
            {step === 1 ? 'Enviar código' : 'Confirmar cambio'}
          </button>
        </div>
      }
    >
      <form id="form-email" onSubmit={step === 1 ? sendCode : confirm}>
        {step === 1 ? (
          <>
            <p className="text-sm text-gray-600 mb-4">
              Por seguridad te pedimos tu clave actual. Enviaremos un código al correo nuevo y el cambio solo se aplica cuando lo confirmes.
            </p>
            <Field label="Correo nuevo">
              <input type="email" required className={inputCls} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoComplete="email" />
            </Field>
            <Field label="Tu clave actual">
              <input type="password" required className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </Field>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-600 mb-4">
              Escribe el código de 6 dígitos que enviamos a <strong>{newEmail}</strong>. Revisa también la carpeta de spam.
            </p>
            <Field label="Código">
              <input
                inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required
                className={`${inputCls} text-center text-xl tracking-[0.4em]`}
                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoComplete="one-time-code"
              />
            </Field>
            <button type="button" className="text-sm text-primary underline" onClick={() => { setStep(1); setCode(''); setError(''); }}>
              Usar otro correo o reenviar el código
            </button>
          </>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      </form>
    </SideDrawer>
  );
}

/* ---------- Cambiar clave ---------- */
function PasswordDrawer({ open, onClose }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (open) { setCurrent(''); setNext(''); setAgain(''); setError(''); } }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    if (next !== again) { setError('Las claves nuevas no coinciden'); return; }
    setBusy(true); setError('');
    try {
      await accountService.changePassword({ currentPassword: current, newPassword: next });
      toast.success('Tu clave fue cambiada');
      onClose();
    } catch (err) {
      setError(accountErrorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="Cambiar clave"
      footer={
        <div className="flex justify-end gap-3">
          <button type="button" className={ghostBtn} onClick={onClose}>Cancelar</button>
          <button type="submit" form="form-password" className={primaryBtn} disabled={busy}>Cambiar clave</button>
        </div>
      }
    >
      <form id="form-password" onSubmit={submit}>
        <Field label="Tu clave actual">
          <input type="password" required className={inputCls} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </Field>
        <Field label="Clave nueva">
          <input type="password" required className={inputCls} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        </Field>
        <PasswordStrengthIndicator password={next} />
        <div className="mt-4">
          <Field label="Repite la clave nueva">
            <input type="password" required className={inputCls} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      </form>
    </SideDrawer>
  );
}

/* ---------- Pedir cambio de un dato protegido ---------- */
function ChangeRequestDrawer({ item, onClose, onSent }) {
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (item) { setValue(''); setReason(''); setError(''); } }, [item]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await accountService.createChangeRequest({ field: item.field, value, reason });
      toast.success('Solicitud enviada. Te avisaremos cuando se revise.');
      onSent();
      onClose();
    } catch (err) {
      setError(accountErrorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <SideDrawer
      open={!!item}
      onClose={onClose}
      title={item ? `Cambiar ${item.label.toLowerCase()}` : ''}
      subtitle={item ? `Dato actual: ${item.value || 'sin dato'}` : ''}
      footer={
        <div className="flex justify-end gap-3">
          <button type="button" className={ghostBtn} onClick={onClose}>Cancelar</button>
          <button type="submit" form="form-request" className={primaryBtn} disabled={busy}>Enviar solicitud</button>
        </div>
      }
    >
      <form id="form-request" onSubmit={submit}>
        <p className="text-sm text-gray-600 mb-4">
          Este dato identifica tu cuenta{item?.field === 'firstName' || item?.field === 'lastName' ? ' y aparece en tus documentos' : ''}, por eso un administrador revisa el cambio antes de aplicarlo.
        </p>
        <Field label={`${item?.label || ''} correcto`}>
          <input required className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Motivo del cambio" hint="Por ejemplo: me equivoqué al escribirlo. Mínimo 10 caracteres.">
          <textarea required rows={4} maxLength={500} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      </form>
    </SideDrawer>
  );
}

export default function MiCuentaPage() {
  const { user, updateUser, refreshUser, logout } = useAuth();
  const [dataOpen, setDataOpen] = useState(false);
  const [sessionsCount, setSessionsCount] = useState(null);

  useEffect(() => {
    sessionService.getActiveSessions()
      .then((r) => { const list = r?.data?.sessions || r?.sessions || r?.data; if (Array.isArray(list)) setSessionsCount(list.length); })
      .catch(() => {});
  }, []);
  const [summary, setSummary] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [emailOpen, setEmailOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [requestItem, setRequestItem] = useState(null);
  const [twoFactorOpen, setTwoFactorOpen] = useState(false);
  const [twoFactor, setTwoFactor] = useState(null);

  const loadTwoFactor = useCallback(async () => {
    try { setTwoFactor((await twoFactorService.getStatus()).data); } catch { /* la fila queda sin estado y el panel lo reintenta */ }
  }, []);
  useEffect(() => { loadTwoFactor(); }, [loadTwoFactor]);

  // La asistente no tiene acceso a /account: no se pide ni se ofrecen sus datos personales
  const isAssistant = user?.role === 'assistant';

  const load = useCallback(async () => {
    if (isAssistant) return;
    try {
      const [s, r] = await Promise.all([accountService.getSummary(), accountService.listChangeRequests()]);
      setSummary(s); setRequests(r); setLoadError('');
    } catch (err) {
      setLoadError(accountErrorMessage(err, 'No pudimos cargar tu cuenta.'));
    }
  }, [isAssistant]);

  useEffect(() => { load(); }, [load]);

  const onEmailChanged = async ({ email }) => {
    updateUser({ email, emailVerified: true });
    await Promise.all([load(), refreshUser()]);
  };

  const profileLink = PROFILE_LINK[user?.role];
  const fullName = [user?.profile?.firstName || user?.firstName, user?.profile?.lastName || user?.lastName].filter(Boolean).join(' ');

  return (
    <div className="min-h-screen bg-[#F2F6F8]">
      <Navbar />
      {/* Diseño REV1 de Nacho (pantalla 16): nombre y correo arriba, aviso del correo y una lista */}
      <ScreenHero eyebrow="Mi cuenta" title={fullName || 'Mi cuenta'} subtitle={summary?.email || user?.email} />

      <main className="max-w-3xl mx-auto px-5 py-5 space-y-3">
        {loadError && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{loadError}</p>}

        {summary && !summary.emailVerified && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="font-bold text-amber-900">Confirma tu correo</p>
            <p className="text-sm text-amber-800">Así puedes recuperar tu clave y recibir avisos.</p>
            <Link to={`/verificar/email?returnTo=${encodeURIComponent('/cuenta')}`} className="mt-4 flex items-center justify-center rounded-xl bg-[#0B2D4A] py-3 font-bold text-white hover:bg-[#071C2E]">
              Enviar enlace
            </Link>
          </section>
        )}

        <Row icon={Lock} title="Cambiar clave" hint="Cámbiala cada cierto tiempo" onClick={() => setPasswordOpen(true)} />
        <Row
          icon={ShieldCheck}
          title="Verificación en dos pasos"
          hint={twoFactor?.enabled ? 'Activa: al entrar pedimos un código de tu teléfono' : 'Protege tu cuenta con un código de tu teléfono'}
          onClick={() => setTwoFactorOpen(true)}
        />
        {user?.role !== 'assistant' && <Row icon={Smartphone} title="Mis dispositivos" hint={sessionsCount == null ? 'Dónde tienes la sesión abierta' : `${plural(sessionsCount, 'sesión abierta', 'sesiones abiertas')}`} to="/settings/sessions" />}
        {!isAssistant && <Row icon={User} title="Datos personales" hint={user?.role === 'doctor' ? 'Nombre, cédula y MPPS' : 'Nombre, cédula y teléfono'} onClick={() => setDataOpen(!dataOpen)} open={dataOpen} />}

        {dataOpen && summary && (
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Correo</p>
                <p className="font-medium text-[#0B2D4A] break-all">{summary.email}</p>
              </div>
              <button type="button" className="text-sm font-bold text-[#0F766E] hover:underline" onClick={() => setEmailOpen(true)}>Cambiar correo</button>
            </div>
            {summary.protectedData.length > 0 && (
              <>
                <ul className="divide-y divide-slate-100">
                  {summary.protectedData.map((d) => {
                    const pending = summary.pendingFields.includes(d.field);
                    return (
                      <li key={d.field} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs uppercase tracking-wide text-slate-500">{d.label}</p>
                          <p className="font-medium text-[#0B2D4A]">{d.value || 'Sin dato'}</p>
                        </div>
                        {pending ? (
                          <span className="inline-flex items-center gap-1 text-sm text-amber-800 bg-amber-100 px-3 py-1 rounded-full">
                            <Clock className="w-4 h-4" aria-hidden="true" /> En revisión
                          </span>
                        ) : (
                          <button type="button" className="text-sm font-bold text-[#0F766E] hover:underline" onClick={() => setRequestItem(d)}>Pedir cambio</button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-slate-500 mt-2">Estos datos te identifican: un administrador revisa cada cambio antes de aplicarlo.</p>
              </>
            )}
            {profileLink && (
              <Link to={profileLink.to} className="mt-3 inline-flex text-sm font-bold text-[#0F766E] hover:underline">{profileLink.label}</Link>
            )}
          </section>
        )}

        {requests.length > 0 && summary && (
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="font-bold text-[#0B2D4A] mb-3">Mis solicitudes</p>
            <ul className="space-y-3">
              {requests.map((r) => {
                const badge = STATUS_BADGE[r.status] || STATUS_BADGE.pending;
                const label = summary.protectedData.find((d) => d.field === r.field)?.label || r.field;
                return (
                  <li key={r.id} className="border border-slate-100 rounded-xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-[#0B2D4A]">{label}: {r.currentValue || 'sin dato'} → {r.requestedValue}</p>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${badge.cls}`}>
                        <badge.Icon className="w-3.5 h-3.5" aria-hidden="true" /> {badge.text}
                      </span>
                    </div>
                    {r.reviewNote && <p className="text-sm text-slate-600 mt-2">Respuesta: {r.reviewNote}</p>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <button type="button" onClick={logout} className="w-full rounded-2xl bg-white p-4 shadow-sm flex items-center gap-4 text-left hover:bg-red-50 transition">
          <span className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center"><LogOut className="w-5 h-5" /></span>
          <span className="font-bold text-red-700">Cerrar sesión</span>
        </button>
      </main>

      <EmailDrawer open={emailOpen} onClose={() => setEmailOpen(false)} currentEmail={summary?.email || user?.email || ''} onChanged={onEmailChanged} />
      <PasswordDrawer open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <TwoFactorDrawer open={twoFactorOpen} onClose={() => setTwoFactorOpen(false)} status={twoFactor} onChanged={loadTwoFactor} />
      <ChangeRequestDrawer item={requestItem} onClose={() => setRequestItem(null)} onSent={load} />
    </div>
  );
}
