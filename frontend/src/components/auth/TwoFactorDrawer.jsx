/**
 * TwoFactorDrawer - CitaMed
 * Activar, desactivar y renovar los códigos de respaldo de la verificación en dos pasos (Mi cuenta).
 * Pasos: intro > scan (QR y primer código) > codes (respaldo) | active > password (desactivar o renovar)
 */
import { useEffect, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import SideDrawer from '../common/SideDrawer/SideDrawer';
import twoFactorService from '../../services/twoFactorService';

const inputCls = 'w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none';
const primaryBtn = 'px-5 py-2.5 bg-primary text-white font-semibold rounded-xl hover:bg-primary/90 disabled:opacity-50 transition';
const dangerBtn = 'px-5 py-2.5 bg-red-600 text-white font-semibold rounded-xl hover:bg-red-700 disabled:opacity-50 transition';
const ghostBtn = 'px-5 py-2.5 text-gray-700 font-medium rounded-xl border border-gray-300 hover:bg-gray-50 transition';
const outlineBtn = 'w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0B2D4A] rounded-xl border border-gray-300 hover:bg-gray-50 transition';

const messageOf = (err) => err.response?.data?.message || 'No pudimos completar la acción. Revisa tu conexión e intenta de nuevo.';

async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast.success(done); } catch { toast.error('No se pudo copiar. Selecciónalo y cópialo a mano.'); }
}

function downloadCodes(codes) {
  const text = `CitaMed: códigos de respaldo\r\n\r\nCada código sirve una sola vez para entrar si no tienes tu teléfono.\r\nGuárdalos en un lugar seguro y no los compartas.\r\n\r\n${codes.join('\r\n')}\r\n`;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'citamed-codigos-de-respaldo.txt';
  a.click();
  URL.revokeObjectURL(url);
}

export default function TwoFactorDrawer({ open, onClose, status, onChanged }) {
  const [step, setStep] = useState('intro');
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState([]);
  const [action, setAction] = useState('disable');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const enabled = !!status?.enabled;

  // Solo al abrir: activar cambia `enabled` y no debe borrar los códigos que se están mostrando
  useEffect(() => {
    if (!open) return;
    setStep(enabled ? 'active' : 'intro');
    setSetup(null); setCodes([]); setCode(''); setPassword(''); setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const run = async (fn) => {
    setBusy(true); setError('');
    try { await fn(); } catch (err) { setError(messageOf(err)); } finally { setBusy(false); }
  };

  const start = () => run(async () => { setSetup((await twoFactorService.generateSecret()).data); setStep('scan'); });

  const activate = (e) => {
    e.preventDefault();
    run(async () => {
      try {
        const r = await twoFactorService.enable(setup.secret, code);
        setCodes(r.data.backupCodes); setStep('codes');
        toast.success('Verificación en dos pasos activada');
        onChanged();
      } finally { setCode(''); }
    });
  };

  const confirmPassword = (e) => {
    e.preventDefault();
    run(async () => {
      if (action === 'disable') {
        await twoFactorService.disable(password);
        toast.success('Verificación en dos pasos desactivada');
        onChanged();
        onClose();
      } else {
        const r = await twoFactorService.regenerateBackupCodes(password);
        setCodes(r.data.backupCodes); setPassword(''); setStep('codes');
        onChanged();
      }
    });
  };

  const askPassword = (what) => { setAction(what); setPassword(''); setError(''); setStep('password'); };
  const left = status?.backupCodesRemaining ?? 0;

  const footer = {
    intro: <><button type="button" className={ghostBtn} onClick={onClose}>Ahora no</button><button type="button" className={primaryBtn} onClick={start} disabled={busy}>{busy ? 'Un momento...' : 'Activar'}</button></>,
    scan: <><button type="button" className={ghostBtn} onClick={onClose}>Cancelar</button><button type="submit" form="form-2fa" className={primaryBtn} disabled={busy || code.length !== 6}>{busy ? 'Verificando...' : 'Confirmar'}</button></>,
    codes: <button type="button" className={primaryBtn} onClick={onClose}>Ya los guardé</button>,
    active: <button type="button" className={ghostBtn} onClick={onClose}>Cerrar</button>,
    password: <><button type="button" className={ghostBtn} onClick={() => { setError(''); setStep('active'); }}>Volver</button><button type="submit" form="form-2fa" className={action === 'disable' ? dangerBtn : primaryBtn} disabled={busy || !password}>{action === 'disable' ? 'Desactivar' : 'Crear códigos nuevos'}</button></>
  }[step];

  return (
    <SideDrawer open={open} onClose={onClose} title="Verificación en dos pasos" footer={<div className="flex justify-end gap-3">{footer}</div>}>
      {step === 'intro' && (
        <div className="space-y-3 text-sm text-gray-600">
          <p>Al entrar te pediremos tu contraseña y un código de 6 dígitos que cambia cada 30 segundos en tu teléfono. Así, aunque alguien sepa tu contraseña, no podrá entrar.</p>
          <p>Necesitas una aplicación gratuita de códigos, como <strong>Google Authenticator</strong> o <strong>Microsoft Authenticator</strong>. Instálala antes de continuar.</p>
        </div>
      )}

      {step === 'scan' && setup && (
        <form id="form-2fa" onSubmit={activate} className="space-y-5">
          <div>
            <p className="text-sm text-gray-600 mb-3"><strong>1.</strong> En tu aplicación de códigos, agrega una cuenta y escanea este código QR.</p>
            <img src={setup.qrCode} alt="Código QR para tu aplicación de códigos" className="w-48 h-48 mx-auto border border-gray-200 rounded-xl" />
          </div>
          <div>
            <p className="text-sm text-gray-600 mb-2">¿Estás en el mismo teléfono? <a href={setup.otpauthUrl} className="font-bold text-[#0F766E] hover:underline">Ábrelo en tu aplicación</a> o copia esta clave:</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-gray-50 px-3 py-2 rounded-lg border border-gray-200 text-sm break-all">{setup.manualEntryKey}</code>
              <button type="button" onClick={() => copy(setup.manualEntryKey, 'Clave copiada')} className="p-2.5 rounded-lg border border-gray-200 hover:bg-gray-50" aria-label="Copiar clave"><Copy className="w-5 h-5 text-gray-600" /></button>
            </div>
          </div>
          <label className="block">
            <span className="block text-sm text-gray-600 mb-2"><strong>2.</strong> Escribe el código de 6 dígitos que aparece en la aplicación.</span>
            <input name="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${inputCls} text-center text-xl tracking-[0.3em]`} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </label>
        </form>
      )}

      {step === 'codes' && (
        <div className="space-y-4">
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">Guarda estos códigos de respaldo ahora: no los volveremos a mostrar. Si pierdes tu teléfono, uno de ellos te deja entrar. Cada uno sirve una sola vez.</p>
          <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
            {codes.map((c) => <li key={c} className="bg-gray-50 px-3 py-2 rounded-lg border border-gray-200 text-center">{c}</li>)}
          </ul>
          <button type="button" className={outlineBtn} onClick={() => downloadCodes(codes)}><Download className="w-4 h-4" /> Descargar códigos</button>
          <button type="button" className={outlineBtn} onClick={() => copy(codes.join('\n'), 'Códigos copiados')}><Copy className="w-4 h-4" /> Copiar códigos</button>
        </div>
      )}

      {step === 'active' && (
        <div className="space-y-4">
          <p className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3">Tu cuenta está protegida: al entrar pedimos un código de tu teléfono.</p>
          <p className={`text-sm ${left <= 3 ? 'text-amber-800 font-semibold' : 'text-gray-600'}`}>
            Te {left === 1 ? 'queda 1 código' : `quedan ${left} códigos`} de respaldo.{left <= 3 ? ' Crea unos nuevos para no quedarte sin acceso.' : ''}
          </p>
          <button type="button" className={outlineBtn} onClick={() => askPassword('regenerate')}>Crear códigos de respaldo nuevos</button>
          <button type="button" className="w-full px-4 py-2.5 text-sm font-semibold text-red-700 rounded-xl border border-red-200 hover:bg-red-50 transition" onClick={() => askPassword('disable')}>Desactivar la verificación</button>
        </div>
      )}

      {step === 'password' && (
        <form id="form-2fa" onSubmit={confirmPassword}>
          <p className="text-sm text-gray-600 mb-4">{action === 'disable' ? 'Tu cuenta quedará protegida solo con la contraseña. Escríbela para confirmar.' : 'Los códigos anteriores dejarán de servir. Escribe tu contraseña para confirmar.'}</p>
          <label className="block">
            <span className="block text-sm font-medium text-gray-700 mb-1">Tu contraseña</span>
            <input type="password" name="clave" autoComplete="current-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        </form>
      )}

      {error && <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
    </SideDrawer>
  );
}
