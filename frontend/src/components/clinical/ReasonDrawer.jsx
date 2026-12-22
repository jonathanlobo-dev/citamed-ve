import { useEffect, useRef, useState } from 'react';
import SideDrawer from '../common/SideDrawer/SideDrawer';

/**
 * Panel corto para una acción que lleva motivo (rechazar una cita, anular un documento).
 * Puede ir encima de otro panel: cancelar o Esc cierra solo este.
 * onConfirm(motivo) hace la acción y muestra sus propios avisos; quien lo usa decide cuándo cerrar.
 */
export default function ReasonDrawer({ open, title, description, confirmLabel, required = false, onConfirm, onClose }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    setReason('');
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  const submit = async (e) => {
    e?.preventDefault();
    if (busy || (required && !reason.trim())) return;
    setBusy(true);
    try {
      await onConfirm(reason.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex gap-2 w-full justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">
            Volver
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy || (required && !reason.trim())}
            className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {busy ? 'Un momento...' : confirmLabel}
          </button>
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        {description && <p className="text-sm text-slate-600">{description}</p>}
        <label className="block text-sm font-semibold text-slate-700">
          Motivo {required ? '' : '(opcional)'}
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-normal"
          />
        </label>
      </form>
    </SideDrawer>
  );
}
