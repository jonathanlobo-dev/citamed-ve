/**
 * SubscriptionsPanel - CitaMed
 * Dentro de la pestaña Planes del superadmin: pagos de suscripción por revisar (aprobar o rechazar con motivo)
 * y datos de pago de CitaMed (vacíos por defecto; el médico los ve en Mi plan).
 * El rechazo pide el motivo en un panel lateral, sin modales.
 */
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, Download, Mail, X } from 'lucide-react';
import SideDrawer from '../../components/common/SideDrawer/SideDrawer';
import {
  adminListPayments, adminApprovePayment, adminRejectPayment, adminGetPaymentInfo, adminSavePaymentInfo,
  adminDownloadReceipt, adminResendReceipt
} from '../../services/subscriptionService';
import { formatVes } from '../../utils/financeLabels';
import { METHOD_LABELS, CYCLE_LABELS, formatDateEs, saveReceiptFile } from '../../utils/subscriptionUi';

const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none';
const INFO_FIELDS = [
  ['pagoMovil', 'Pago móvil (banco, teléfono, cédula)'],
  ['transferencia', 'Transferencia (banco, cuenta, titular)'],
  ['zelle', 'Zelle (correo y titular)'],
  ['notes', 'Notas para el médico (opcional)']
];

export default function SubscriptionsPanel() {
  const [enabled, setEnabled] = useState(true);
  const [payments, setPayments] = useState(null);
  const [approved, setApproved] = useState([]);
  const [info, setInfo] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, done, paymentInfo] = await Promise.all([adminListPayments('pending'), adminListPayments('approved'), adminGetPaymentInfo()]);
      if (list && list.enabled === false) { setEnabled(false); return; }
      setPayments(Array.isArray(list) ? list : []);
      setApproved(Array.isArray(done) ? done.filter((p) => p.receiptNumber) : []);
      setInfo(paymentInfo);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron cargar los pagos');
      setPayments([]);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const approve = async (p) => {
    setBusyId(p.id);
    try {
      const done = await adminApprovePayment(p.id);
      if (done?.receiptEmailed) toast.success('Pago aprobado. El recibo salió al correo del médico.');
      else toast('Pago aprobado, pero el correo con el recibo no salió. Usa Reenviar.');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo aprobar');
      await load();
    } finally { setBusyId(null); }
  };

  const reject = async () => {
    setBusyId(rejecting.id);
    try {
      await adminRejectPayment(rejecting.id, reason);
      toast.success('Pago rechazado');
      setRejecting(null);
      setReason('');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo rechazar');
    } finally { setBusyId(null); }
  };

  const download = async (p) => {
    setBusyId(p.id);
    try {
      saveReceiptFile(await adminDownloadReceipt(p.id), p.receiptNumber);
    } catch {
      toast.error('No se pudo descargar el recibo');
    } finally { setBusyId(null); }
  };

  const resend = async (p) => {
    setBusyId(p.id);
    try {
      await adminResendReceipt(p.id);
      toast.success(`Recibo enviado a ${p.doctorEmail}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo reenviar');
    } finally { setBusyId(null); }
  };

  const saveInfo = async () => {
    setSavingInfo(true);
    try {
      setInfo(await adminSavePaymentInfo(info));
      toast.success('Datos de pago guardados');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron guardar');
    } finally { setSavingInfo(false); }
  };

  if (!enabled) {
    return <p className="mt-8 text-sm text-gray-500">Las suscripciones están apagadas en el servidor (SUBSCRIPTIONS_ENABLED).</p>;
  }

  return (
    <div className="mt-10 space-y-8" data-testid="subscriptions-panel">
      <section>
        <h2 className="text-lg font-bold text-gray-900">Pagos por revisar</h2>
        {payments === null ? (
          <p className="text-sm text-gray-500 mt-2">Cargando...</p>
        ) : payments.length === 0 ? (
          <p className="text-sm text-gray-500 bg-white rounded-xl border border-gray-100 p-6 text-center mt-3">No hay pagos pendientes.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {payments.map((p) => (
              <li key={p.id} className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0 text-sm">
                  <p className="font-bold text-gray-900">{p.doctorName || p.doctorEmail}</p>
                  <p className="text-gray-600">{p.planName} · {CYCLE_LABELS[p.billingCycle]} · esperado ${p.expectedAmountUsd}{p.exchangeRate ? ` = ${formatVes(p.expectedAmountUsd * p.exchangeRate)} (tasa BCV ${formatVes(p.exchangeRate)})` : ''}</p>
                  <p className="text-gray-600">Reportó {p.reportedCurrency === 'VES' ? formatVes(p.reportedAmount) : `$${p.reportedAmount}`} por {METHOD_LABELS[p.method]}, ref. {p.reference}, el {formatDateEs(p.paidAt)}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={busyId === p.id} onClick={() => approve(p)} className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-2 text-sm font-bold text-white disabled:opacity-60"><Check className="w-4 h-4" />Aprobar</button>
                  <button type="button" disabled={busyId === p.id} onClick={() => { setRejecting(p); setReason(''); }} className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-60"><X className="w-4 h-4" />Rechazar</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-lg font-bold text-gray-900">Recibos emitidos</h2>
        <p className="text-sm text-gray-600">Se crean solos al aprobar un pago y salen al correo del médico.</p>
        {approved.length === 0 ? (
          <p className="text-sm text-gray-500 bg-white rounded-xl border border-gray-100 p-6 text-center mt-3">Todavía no hay recibos.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {approved.map((p) => (
              <li key={p.id} className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0 text-sm">
                  <p className="font-bold text-gray-900">{p.receiptNumber} · {p.doctorName || p.doctorEmail}</p>
                  <p className="text-gray-600">{p.planName} · {CYCLE_LABELS[p.billingCycle]} · {p.reportedCurrency === 'VES' ? formatVes(p.reportedAmount) : `$${p.reportedAmount}`} · cubre hasta el {formatDateEs(p.periodEnd)}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={busyId === p.id} onClick={() => download(p)} className="inline-flex items-center gap-1 rounded-lg border border-[#0F766E] px-3 py-2 text-sm font-bold text-[#0F766E] disabled:opacity-60"><Download className="w-4 h-4" />Descargar</button>
                  <button type="button" disabled={busyId === p.id} onClick={() => resend(p)} className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-bold text-gray-700 disabled:opacity-60"><Mail className="w-4 h-4" />Reenviar</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-lg font-bold text-gray-900">Datos de pago de CitaMed</h2>
        <p className="text-sm text-gray-600">Los ve el médico en Mi plan. Si están vacíos, se le pide escribir a soporte@citamedve.app.</p>
        {info && (
          <div className="mt-3 bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            {INFO_FIELDS.map(([key, label]) => (
              <label key={key} className="block text-sm font-semibold text-gray-700">{label}
                <textarea rows={2} maxLength={600} className={`${inputCls} mt-1 font-normal`} value={info[key] || ''} onChange={(e) => setInfo((i) => ({ ...i, [key]: e.target.value }))} />
              </label>
            ))}
            <button type="button" disabled={savingInfo} onClick={saveInfo} className="rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{savingInfo ? 'Guardando...' : 'Guardar datos de pago'}</button>
          </div>
        )}
      </section>

      <SideDrawer
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title="Rechazar pago"
        subtitle={rejecting ? `${rejecting.doctorName || rejecting.doctorEmail} · ref. ${rejecting.reference}` : ''}
        footer={(
          <button type="button" disabled={busyId !== null || reason.trim().length < 3} onClick={reject} className="w-full rounded-lg bg-red-600 px-4 py-2.5 font-bold text-white disabled:opacity-60">Rechazar pago</button>
        )}
      >
        <label className="block text-sm font-semibold text-gray-700">Motivo (lo verá el médico)
          <textarea rows={4} maxLength={300} className={`${inputCls} mt-1 font-normal`} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      </SideDrawer>
    </div>
  );
}
