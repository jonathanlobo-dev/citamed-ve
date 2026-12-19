/**
 * DoctorPlanSection - CitaMed
 * En el panel lateral del médico (superadmin): cambiar su plan y poner excepciones de límites
 * que pisan las del plan. Campo vacío = usa el valor del plan. Cada cambio queda en auditoría.
 */
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import adminService from '../../services/adminService';
import { LIMIT_FIELDS } from '../../utils/planLimitFields';
import { FEATURES } from '../../config/features';
import { adminGetDoctorSubscription } from '../../services/subscriptionService';
import { formatDateEs } from '../../utils/subscriptionUi';

const STATE_TEXT = { legacy: 'Cuenta anterior (acceso completo)', trial: 'En prueba gratis', active: 'Plan activo', in_review: 'Pago en revisión', expired: 'Vencida (no recibe citas nuevas)' };

const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none';

export default function DoctorPlanSection({ doctorId }) {
  const [plans, setPlans] = useState([]);
  const [planId, setPlanId] = useState('basico');
  const [overrides, setOverrides] = useState({}); // por llave: '' (del plan), número como texto, 'true' o 'false'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [subStatus, setSubStatus] = useState(null);

  useEffect(() => {
    if (!FEATURES.subscriptions) return;
    adminGetDoctorSubscription(doctorId).then(setSubStatus).catch(() => setSubStatus(null));
  }, [doctorId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([adminService.getPlans(), adminService.getDoctorPlan(doctorId)])
      .then(([plansRes, docRes]) => {
        if (!alive) return;
        setPlans(plansRes.data || []);
        setPlanId(docRes.data.planId);
        setOverrides(Object.fromEntries(Object.entries(docRes.data.overrides || {}).map(([k, v]) => [k, String(v)])));
      })
      .catch((err) => toast.error(err.response?.data?.message || 'No se pudo cargar el plan del médico'))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [doctorId]);

  const plan = plans.find((p) => p.id === planId);

  const save = async () => {
    const payload = {};
    for (const f of LIMIT_FIELDS) {
      const raw = String(overrides[f.key] ?? '').trim();
      if (raw === '') { payload[f.key] = null; continue; }
      if (f.type === 'bool') { payload[f.key] = raw === 'true'; continue; }
      const n = Number(raw);
      if (!Number.isInteger(n) || n < f.min || n > f.max) {
        return toast.error(`${f.label}: escribe un entero entre ${f.min} y ${f.max}, o déjalo vacío.`);
      }
      payload[f.key] = n;
    }
    setSaving(true);
    try {
      await adminService.updateDoctorPlan(doctorId, { planId, overrides: payload });
      toast.success('Plan del médico guardado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar el plan');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-xs text-gray-500 mb-6">Cargando plan...</p>;

  return (
    <div className="mb-6" data-testid="doctor-plan-section">
      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Plan del médico</h4>
      {subStatus && subStatus.enabled !== false && (
        <p className="text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 mb-3" data-testid="doctor-subscription-status">
          Suscripción: <strong>{STATE_TEXT[subStatus.state] || subStatus.state}</strong>
          {subStatus.endsAt && subStatus.state !== 'legacy' ? ` · hasta el ${formatDateEs(subStatus.endsAt)}` : ''}
        </p>
      )}
      <label htmlFor="doctor-plan-select" className="block text-sm font-semibold text-gray-700 mb-1">Plan</label>
      <select id="doctor-plan-select" className={inputCls} value={planId} onChange={(e) => setPlanId(e.target.value)}>
        {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>

      <p className="text-xs text-gray-500 mt-4 mb-2">Excepciones para este médico (vacío = lo que dice su plan):</p>
      <div className="space-y-3">
        {LIMIT_FIELDS.map((f) => (
          <div key={f.key}>
            <label htmlFor={`ov-${f.key}`} className="block text-xs font-semibold text-gray-700 mb-1">{f.label}</label>
            {f.type === 'bool' ? (
              <select id={`ov-${f.key}`} className={inputCls} value={overrides[f.key] ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, [f.key]: e.target.value }))}>
                <option value="">Según el plan ({plan?.limits?.[f.key] ? 'sí' : 'no'})</option>
                <option value="true">Sí, siempre</option>
                <option value="false">No, siempre</option>
              </select>
            ) : (
              <input
                id={`ov-${f.key}`}
                type="number"
                min={f.min}
                max={f.max}
                step="1"
                className={inputCls}
                placeholder={`Según el plan (${plan?.limits?.[f.key] ?? '-'})`}
                value={overrides[f.key] ?? ''}
                onChange={(e) => setOverrides((o) => ({ ...o, [f.key]: e.target.value }))}
              />
            )}
          </div>
        ))}
      </div>
      <button type="button" onClick={save} disabled={saving} className="mt-4 w-full px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/90 disabled:opacity-50">
        {saving ? 'Guardando...' : 'Guardar plan'}
      </button>
    </div>
  );
}
