/**
 * TwoFactorLoginDrawer - CitaMed
 * Segundo paso al iniciar sesión: código de la app del teléfono o un código de respaldo.
 */
import { useEffect, useState } from 'react';
import SideDrawer from '../common/SideDrawer/SideDrawer';

export default function TwoFactorLoginDrawer({ isOpen, onClose, onVerify, loading = false, error = null }) {
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');

  useEffect(() => { if (isOpen) { setBackup(false); setCode(''); } }, [isOpen]);
  // Código rechazado: se limpia para escribir el siguiente
  useEffect(() => { if (error) setCode(''); }, [error]);

  const size = backup ? 8 : 6;
  const submit = (e) => {
    e.preventDefault();
    if (!loading && code.length === size) onVerify(code);
  };

  return (
    <SideDrawer
      open={isOpen}
      onClose={onClose}
      title="Verificación en dos pasos"
      footer={
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={loading} className="px-5 py-2.5 text-gray-700 font-medium rounded-xl border border-gray-300 hover:bg-gray-50 transition">Cancelar</button>
          <button type="submit" form="form-2fa-login" disabled={loading || code.length !== size} className="px-5 py-2.5 bg-primary text-white font-semibold rounded-xl hover:bg-primary/90 disabled:opacity-50 transition">
            {loading ? 'Verificando...' : 'Entrar'}
          </button>
        </div>
      }
    >
      <form id="form-2fa-login" onSubmit={submit}>
        <label className="block">
          <span className="block text-sm text-gray-600 mb-3">
            {backup
              ? 'Escribe uno de tus códigos de respaldo. Cada uno sirve una sola vez.'
              : 'Abre tu aplicación de códigos y escribe los 6 dígitos que aparecen para CitaMed.'}
          </span>
          <input
            key={backup ? 'respaldo' : 'app'}
            autoFocus
            name="codigo"
            aria-label={backup ? 'Código de respaldo' : 'Código de 6 dígitos'}
            inputMode={backup ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            maxLength={size}
            value={code}
            onChange={(e) => setCode(backup ? e.target.value.toUpperCase().replace(/[^A-F0-9]/g, '') : e.target.value.replace(/\D/g, ''))}
            className="w-full px-4 py-3 border border-gray-300 rounded-xl text-center text-xl tracking-[0.3em] focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
          />
        </label>
        {error && <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        <button type="button" onClick={() => { setBackup(!backup); setCode(''); }} className="mt-5 text-sm font-bold text-[#0F766E] hover:underline text-left">
          {backup ? 'Usar el código de la aplicación' : '¿No tienes tu teléfono? Usa un código de respaldo'}
        </button>
      </form>
    </SideDrawer>
  );
}
