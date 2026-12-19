/**
 * MiPlanPage - CitaMed (/medico/plan)
 * Estado de la suscripción del médico, planes con precios, reporte de pago e historial.
 * Solo se muestra con FEATURES.subscriptions; si el servidor no tiene SUBSCRIPTIONS_ENABLED dice que
 * la cuenta tiene acceso completo.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Clock, AlertCircle, ShieldCheck, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import Navbar from '../../components/common/Navbar/Navbar';
import ScreenHero from '../../components/common/ScreenHero';
import { getPublicPlans } from '../../services/plansService';
import exchangeRateService from '../../services/exchangeRateService';
import { formatVes } from '../../utils/financeLabels';
import { getMySubscription, reportPayment, downloadMyReceipt } from '../../services/subscriptionService';
import {
  expiredNotice, METHOD_LABELS, CYCLE_LABELS, PAYMENT_STATUS_LABELS, dayWord, formatDateEs, amountFor, hasPaymentInfo,
  currencyFor, payableAmount, parseAmount, saveReceiptFile
} from '../../utils/subscriptionUi';

const inputCls = 'w-full px-4 py-3 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-[#00B9A5]/30 focus:border-[#00B9A5] outline-none';
const money = (n) => `$${Number.isInteger(Number(n)) ? Number(n) : Number(n).toFixed(2)}`;
const todayYmd = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());

const STATE_HEAD = {
  trial: { eyebrow: 'Prueba gratis', title: (s) => `Te quedan ${dayWord(s.daysLeft)}` },
  active: { eyebrow: 'Plan activo', title: (s) => `Plan ${s.planId === 'pro' ? 'Pro' : 'Básico'} activo` },
  in_review: { eyebrow: 'Pago en revisión', title: () => 'Estamos revisando tu pago' },
  expired: { eyebrow: 'Mi plan', title: () => 'Elige un plan para volver a recibir citas' },
  legacy: { eyebrow: 'Mi plan', title: () => 'Tu cuenta tiene acceso completo' }
};

export default function MiPlanPage() {
  const [sub, setSub] = useState(null);
  const [plans, setPlans] = useState([]);
  const [error, setError] = useState(false);
  const [form, setForm] = useState({ planId: 'pro', billingCycle: 'monthly', method: 'pago_movil', reference: '', paidAt: todayYmd(), amount: null }); // amount null = el sugerido; si el médico escribe, manda lo suyo
  const [rate, setRate] = useState(null);
  const [saving, setSaving] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([getMySubscription(), getPublicPlans().catch(() => [])]);
      setSub(s);
      setPlans(p);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    exchangeRateService.getCurrentRates().then((r) => setRate(Number(r?.data?.usd?.rate) || null)).catch(() => {});
  }, []);

  const selectedPlan = useMemo(() => plans.find((p) => p.id === form.planId), [plans, form.planId]);
  const expected = amountFor(selectedPlan, form.billingCycle);
  const currency = currencyFor(form.method);
  const suggested = payableAmount(expected, form.method, rate);
  const amountText = form.amount ?? (suggested === null ? '' : suggested.toFixed(2).replace('.', ','));
  // Al cambiar el plan, el período o el método se vuelve a calcular el monto
  const setAndRecalc = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, amount: null }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await reportPayment({ ...form, amount: parseAmount(amountText) });
      toast.success('Pago enviado. Lo revisaremos pronto.');
      setForm((f) => ({ ...f, reference: '', amount: null }));
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo enviar el pago');
    } finally {
      setSaving(false);
    }
  };

  const downloadReceipt = async (p) => {
    setReceiptBusy(p.id);
    try {
      saveReceiptFile(await downloadMyReceipt(p.id), p.receiptNumber);
    } catch {
      toast.error('No se pudo descargar el recibo. Intenta de nuevo.');
    } finally {
      setReceiptBusy(null);
    }
  };

  const head = STATE_HEAD[sub?.state] || STATE_HEAD.legacy;
  const showForm = sub?.enabled && sub.state !== 'legacy' && !sub.pendingPayment;

  return (
    <div className="min-h-screen bg-[#F2F6F8] text-slate-900 pb-16">
      <Navbar />
      <ScreenHero
        eyebrow={head.eyebrow}
        title={sub ? head.title(sub) : ' '}
        subtitle={sub?.state === 'trial' || sub?.state === 'active' ? `Hasta el ${formatDateEs(sub.endsAt)}` : undefined}
      />

      <main className="max-w-3xl mx-auto px-5 py-5 space-y-4">
        {error && (
          <section className="bg-white rounded-2xl p-5 shadow-sm flex gap-3 text-slate-700">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>No pudimos cargar tu plan. <button type="button" onClick={load} className="font-bold text-[#0F766E] underline">Reintentar</button></span>
          </section>
        )}

        {sub && sub.enabled === false && (
          <section className="bg-white rounded-2xl p-5 shadow-sm flex gap-3">
            <ShieldCheck className="w-5 h-5 text-[#0F766E] shrink-0" />
            <p className="text-slate-700">Tu cuenta tiene acceso completo. No necesitas pagar nada por ahora.</p>
          </section>
        )}

        {sub?.enabled && sub.state === 'legacy' && (
          <section className="bg-white rounded-2xl p-5 shadow-sm flex gap-3">
            <ShieldCheck className="w-5 h-5 text-[#0F766E] shrink-0" />
            <p className="text-slate-700">Tu cuenta tiene acceso completo. No necesitas pagar nada por ahora.</p>
          </section>
        )}

        {sub?.state === 'expired' && (
          <section className="bg-red-50 border border-red-200 rounded-2xl p-5 text-slate-800">{expiredNotice(sub)}</section>
        )}

        {sub?.pendingPayment && (
          <section className="bg-amber-50 border border-amber-300 rounded-2xl p-5 flex gap-3">
            <Clock className="w-5 h-5 text-amber-700 shrink-0" />
            <p className="text-slate-800">
              Recibimos tu pago de {money(sub.pendingPayment.expectedAmountUsd)} ({sub.pendingPayment.planName}, {CYCLE_LABELS[sub.pendingPayment.billingCycle].toLowerCase()}), referencia {sub.pendingPayment.reference}. Lo estamos revisando.
            </p>
          </section>
        )}

        {sub?.enabled && sub.state !== 'legacy' && plans.length > 0 && (
          <section className="grid gap-3 sm:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className={`bg-white rounded-2xl p-5 shadow-sm border-2 ${form.planId === p.id ? 'border-[#0F766E]' : 'border-transparent'}`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-extrabold text-[#0B2D4A]">{p.name}</h2>
                  {p.isPopular && <span className="text-xs font-bold bg-[#FF8A00] text-white px-2.5 py-1 rounded-full">Recomendado</span>}
                </div>
                <p className="mt-2"><span className="text-3xl font-extrabold text-[#0B2D4A]">{money(p.priceMonthlyUsd)}</span><span className="text-slate-500">/mes</span></p>
                {Number(p.annualTotalUsd) > 0 && <p className="text-sm text-teal-700">o {money(p.annualTotalUsd)} al año</p>}
                <ul className="mt-3 space-y-1.5">
                  {(p.features || []).map((f) => (
                    <li key={f} className="flex gap-2 text-sm text-slate-700"><Check className="w-4 h-4 mt-0.5 text-[#00B9A5] shrink-0" />{f}</li>
                  ))}
                </ul>
                {showForm && (
                  <button type="button" onClick={() => setForm((f) => ({ ...f, planId: p.id, amount: null }))} className="mt-4 w-full rounded-xl bg-[#0F766E] py-2.5 font-bold text-white">
                    {form.planId === p.id ? 'Elegido' : `Elegir ${p.name}`}
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {showForm && (
          <section className="bg-white rounded-2xl p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-extrabold text-[#0B2D4A]">Pagar y avisarnos</h2>
            {hasPaymentInfo(sub.paymentInfo) ? (
              <div className="rounded-xl bg-[#F2F6F8] p-4 text-sm text-slate-700 space-y-2">
                <p className="font-bold text-[#0B2D4A]">Datos para pagar a CitaMed</p>
                {sub.paymentInfo.pagoMovil && <p><strong>Pago móvil:</strong> <span className="whitespace-pre-line">{sub.paymentInfo.pagoMovil}</span></p>}
                {sub.paymentInfo.transferencia && <p><strong>Transferencia:</strong> <span className="whitespace-pre-line">{sub.paymentInfo.transferencia}</span></p>}
                {sub.paymentInfo.zelle && <p><strong>Zelle:</strong> <span className="whitespace-pre-line">{sub.paymentInfo.zelle}</span></p>}
                {sub.paymentInfo.notes && <p className="text-slate-500 whitespace-pre-line">{sub.paymentInfo.notes}</p>}
              </div>
            ) : (
              <p className="rounded-xl bg-[#F2F6F8] p-4 text-sm text-slate-700">
                Para pagar, escribe a <a className="font-bold text-[#0F766E] underline" href="mailto:soporte@citamedve.app">soporte@citamedve.app</a> y te damos los datos.
              </p>
            )}

            <form onSubmit={submit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-semibold text-slate-700">Plan
                  <select className={`${inputCls} mt-1`} value={form.planId} onChange={setAndRecalc('planId')}>
                    {(plans.length ? plans : [{ id: 'basico', name: 'Básico' }, { id: 'pro', name: 'Pro' }]).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-semibold text-slate-700">Período
                  <select className={`${inputCls} mt-1`} value={form.billingCycle} onChange={setAndRecalc('billingCycle')}>
                    <option value="monthly">Mensual</option>
                    <option value="annual">Anual</option>
                  </select>
                </label>
              </div>
              <label className="block text-sm font-semibold text-slate-700">Método de pago
                <select className={`${inputCls} mt-1`} value={form.method} onChange={setAndRecalc('method')}>
                  {Object.entries(METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              {expected !== null && (
                <div className="rounded-xl bg-[#E6F4F1] p-4 text-slate-800">
                  <p className="text-sm">Debes pagar</p>
                  <p className="text-2xl font-extrabold text-[#0B2D4A]">{currency === 'VES' && suggested !== null ? formatVes(suggested) : money(expected)}</p>
                  <p className="text-sm text-slate-600">Precio final, no se suma nada más.</p>
                  {currency === 'VES' && (suggested !== null
                    ? <p className="text-sm text-slate-600">{money(expected)} a la tasa BCV de hoy: {formatVes(rate)} por dólar</p>
                    : <p className="text-sm text-slate-600">Págalo en bolívares a la tasa BCV del día.</p>)}
                </div>
              )}
              <label className="block text-sm font-semibold text-slate-700">Referencia
                <input className={`${inputCls} mt-1`} value={form.reference} onChange={set('reference')} maxLength={80} required />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-semibold text-slate-700">Fecha del pago
                  <input type="date" className={`${inputCls} mt-1`} value={form.paidAt} max={todayYmd()} onChange={set('paidAt')} required />
                </label>
                <label className="block text-sm font-semibold text-slate-700">{currency === 'VES' ? 'Monto pagado (Bs.)' : 'Monto pagado ($)'}
                  <input inputMode="decimal" className={`${inputCls} mt-1`} value={amountText} onChange={set('amount')} required />
                </label>
              </div>
              <button type="submit" disabled={saving} className="w-full rounded-xl bg-[#0F766E] py-3 font-bold text-white disabled:opacity-60">
                {saving ? 'Enviando...' : 'Ya pagué, avisar a CitaMed'}
              </button>
            </form>
          </section>
        )}

        {sub?.payments?.length > 0 && (
          <section className="bg-white rounded-2xl p-5 shadow-sm">
            <h2 className="text-lg font-extrabold text-[#0B2D4A] mb-3">Mis pagos</h2>
            <ul className="divide-y divide-slate-100">
              {sub.payments.map((p) => (
                <li key={p.id} className="py-3 flex flex-wrap items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900">{p.planName} · {CYCLE_LABELS[p.billingCycle]} · {money(p.expectedAmountUsd)}</span>
                    <span className="block text-sm text-slate-500">{METHOD_LABELS[p.method]} · ref. {p.reference} · {formatDateEs(p.paidAt)}</span>
                    {p.status === 'rejected' && p.rejectReason && <span className="block text-sm text-red-700">Motivo: {p.rejectReason}</span>}
                    {p.status === 'approved' && p.periodEnd && <span className="block text-sm text-slate-500">Cubre hasta el {formatDateEs(p.periodEnd)}</span>}
                    {p.receiptNumber && (
                      <button type="button" disabled={receiptBusy === p.id} onClick={() => downloadReceipt(p)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#0F766E] px-3 py-1.5 text-sm font-bold text-[#0F766E] disabled:opacity-60">
                        <Download className="w-4 h-4" />{receiptBusy === p.id ? 'Descargando...' : `Recibo ${p.receiptNumber}`}
                      </button>
                    )}
                  </span>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${p.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : p.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                    {PAYMENT_STATUS_LABELS[p.status]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
