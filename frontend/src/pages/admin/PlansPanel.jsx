/**
 * PlansPanel - CitaMed
 * Pestaña "Planes" del superadmin: tarjetas de los planes de suscripción del médico y su edición
 * en un panel lateral. Solo datos: todavía no se cobra ni se bloquea nada según el plan.
 */

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2, ArrowUp, ArrowDown, Star, Check } from 'lucide-react';
import SideDrawer from '../../components/common/SideDrawer/SideDrawer';
import adminService from '../../services/adminService';
import { LIMIT_FIELDS, limitsToForm, formToLimits } from '../../utils/planLimitFields';

const inputCls = 'w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none';
const labelCls = 'block text-sm font-semibold text-gray-700 mb-1';

const money = (n) => {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

function toForm(plan) {
  return {
    name: plan.name,
    description: plan.description || '',
    priceMonthlyUsd: String(plan.priceMonthlyUsd),
    annualMonths: String(plan.annualMonths),
    features: [...plan.features],
    limits: limitsToForm(plan.limits),
    isPopular: plan.isPopular,
    active: plan.active,
    sortOrder: String(plan.sortOrder)
  };
}

export default function PlansPanel() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.getPlans();
      setPlans(res.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron cargar los planes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const open = (plan) => { setSelected(plan); setForm(toForm(plan)); };
  const close = () => { setSelected(null); setForm(null); };
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const setFeature = (i, value) => set({ features: form.features.map((f, idx) => (idx === i ? value : f)) });
  const removeFeature = (i) => set({ features: form.features.filter((_, idx) => idx !== i) });
  const addFeature = () => set({ features: [...form.features, ''] });
  const moveFeature = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= form.features.length) return;
    const next = [...form.features];
    [next[i], next[j]] = [next[j], next[i]];
    set({ features: next });
  };

  // Vista previa del anual con lo que se está escribiendo
  const price = Number(form?.priceMonthlyUsd);
  const months = Number(form?.annualMonths);
  const previewOk = form && Number.isFinite(price) && price >= 0 && Number.isInteger(months) && months >= 1 && months <= 12;

  const save = async () => {
    if (!form.name.trim()) return toast.error('El nombre es obligatorio');
    if (form.priceMonthlyUsd.trim() === '' || !Number.isFinite(price) || price < 0) return toast.error('El precio mensual debe ser 0 o mayor');
    if (!Number.isInteger(months) || months < 1 || months > 12) return toast.error('Los meses del plan anual deben ser de 1 a 12');
    const parsed = formToLimits(form.limits);
    if (parsed.error) return toast.error(parsed.error);
    setSaving(true);
    try {
      const res = await adminService.updatePlan(selected.id, {
        name: form.name.trim(),
        description: form.description.trim(),
        priceMonthlyUsd: price,
        annualMonths: months,
        features: form.features.map((f) => f.trim()).filter(Boolean),
        limits: parsed.limits,
        isPopular: form.isPopular,
        active: form.active,
        sortOrder: Number(form.sortOrder) || 0
      });
      toast.success('Plan guardado');
      setPlans((list) => list.map((p) => (p.id === res.data.id ? res.data : p)).sort((a, b) => a.sortOrder - b.sortOrder));
      close();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar el plan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-bold text-gray-900">Planes de suscripción del médico</h2>
        <p className="text-sm text-gray-600">
          Aquí defines nombre, precio y funciones. Los límites de cada plan solo se aplican cuando el servidor tiene PLAN_LIMITS_ENABLED encendida; todavía no se cobra.
        </p>
      </div>

      {loading ? (
        <p className="text-gray-500 text-sm">Cargando...</p>
      ) : plans.length === 0 ? (
        <p className="text-gray-500 text-sm bg-white rounded-xl border border-gray-100 p-6 text-center">No hay planes creados.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {plans.map((p) => (
            <div key={p.id} className={`bg-white rounded-2xl border p-5 flex flex-col ${p.active ? 'border-gray-200' : 'border-gray-200 opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-gray-900">{p.name}</h3>
                    {p.isPopular && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full">
                        <Star className="w-3.5 h-3.5" aria-hidden="true" /> Popular
                      </span>
                    )}
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${p.active ? 'text-emerald-800 bg-emerald-100' : 'text-gray-700 bg-gray-200'}`}>
                      {p.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>
                  {p.description && <p className="text-sm text-gray-600 mt-1">{p.description}</p>}
                </div>
                <button type="button" onClick={() => open(p)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline shrink-0">
                  <Pencil className="w-4 h-4" aria-hidden="true" /> Editar
                </button>
              </div>

              <p className="mt-4 text-3xl font-extrabold text-gray-900">
                {money(p.priceMonthlyUsd)} USD<span className="text-sm font-medium text-gray-500"> al mes</span>
              </p>
              <p className="text-sm text-gray-700 mt-1">
                {money(p.annualTotalUsd)} USD al año, pagas {p.annualMonths} {p.annualMonths === 1 ? 'mes' : 'meses'}
                {p.annualSavingsUsd > 0 && <span className="text-emerald-700 font-semibold"> (ahorras {money(p.annualSavingsUsd)} USD)</span>}
              </p>

              {p.limits && (
                <p className="mt-3 text-xs text-gray-600 bg-gray-50 rounded-lg px-3 py-2">
                  IA {p.limits.aiActionsPerMonth}/mes, asistentes {p.limits.maxAssistants}, reportes {p.limits.hasReports ? 'sí' : 'no'}, estilo de página {p.limits.hasPublicTheme ? 'sí' : 'no'}
                </p>
              )}

              <ul className="mt-4 space-y-1.5 text-sm text-gray-700">
                {p.features.map((f, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <SideDrawer
        open={!!selected}
        onClose={close}
        title="Editar plan"
        subtitle={selected ? selected.id : ''}
        footer={form ? (
          <div className="flex justify-end gap-3">
            <button type="button" onClick={close} disabled={saving} className="px-5 py-2.5 font-semibold rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              Cancelar
            </button>
            <button type="button" onClick={save} disabled={saving} className="px-5 py-2.5 font-semibold rounded-xl bg-primary text-white hover:bg-primary/90 disabled:opacity-50">
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        ) : null}
      >
        {form && (
          <div className="space-y-5">
            <div>
              <label htmlFor="plan-name" className={labelCls}>Nombre</label>
              <input id="plan-name" className={inputCls} value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
            </div>
            <div>
              <label htmlFor="plan-desc" className={labelCls}>Descripción</label>
              <textarea id="plan-desc" rows={2} className={inputCls} value={form.description} maxLength={500} onChange={(e) => set({ description: e.target.value })} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="plan-price" className={labelCls}>Precio mensual (USD)</label>
                <input id="plan-price" type="number" min="0" step="0.01" inputMode="decimal" className={inputCls} value={form.priceMonthlyUsd} onChange={(e) => set({ priceMonthlyUsd: e.target.value })} />
              </div>
              <div>
                <label htmlFor="plan-months" className={labelCls}>Meses que se pagan al año</label>
                <input id="plan-months" type="number" min="1" max="12" step="1" className={inputCls} value={form.annualMonths} onChange={(e) => set({ annualMonths: e.target.value })} />
              </div>
            </div>
            {previewOk && (
              <p className="text-sm bg-gray-50 rounded-xl p-3 text-gray-700">
                {money(price * months)} USD al año, pagas {months} {months === 1 ? 'mes' : 'meses'}
                {price * (12 - months) > 0 && <> (ahorras {money(price * (12 - months))} USD)</>}
              </p>
            )}

            <div>
              <label htmlFor="plan-order" className={labelCls}>Orden de aparición</label>
              <input id="plan-order" type="number" min="0" step="1" className={inputCls} value={form.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
            </div>

            <div className="flex flex-col gap-2">
              <label className="inline-flex items-center gap-2 text-sm text-gray-800">
                <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
                Activo (visible al público)
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-gray-800">
                <input type="checkbox" checked={form.isPopular} onChange={(e) => set({ isPopular: e.target.checked })} />
                Marcar como popular
              </label>
            </div>

            <div>
              <p className={labelCls}>Límites del plan</p>
              <div className="space-y-3 bg-gray-50 rounded-xl p-3">
                {LIMIT_FIELDS.map((f) => (
                  f.type === 'bool' ? (
                    <label key={f.key} className="flex items-center gap-2 text-sm text-gray-800">
                      <input
                        type="checkbox"
                        checked={!!form.limits[f.key]}
                        onChange={(e) => set({ limits: { ...form.limits, [f.key]: e.target.checked } })}
                      />
                      {f.label}
                    </label>
                  ) : (
                    <div key={f.key}>
                      <label htmlFor={`limit-${f.key}`} className="block text-sm text-gray-800 mb-1">{f.label}</label>
                      <input
                        id={`limit-${f.key}`}
                        type="number"
                        min={f.min}
                        max={f.max}
                        step="1"
                        className={inputCls}
                        value={form.limits[f.key]}
                        onChange={(e) => set({ limits: { ...form.limits, [f.key]: e.target.value } })}
                      />
                    </div>
                  )
                ))}
              </div>
            </div>

            <div>
              <p className={labelCls}>Funciones del plan (texto que ve el público)</p>
              <ul className="space-y-2">
                {form.features.map((f, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <input
                      aria-label={`Función ${i + 1}`}
                      className={inputCls}
                      value={f}
                      maxLength={200}
                      onChange={(e) => setFeature(i, e.target.value)}
                    />
                    <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => moveFeature(i, -1)} className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-30">
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button type="button" aria-label="Bajar" disabled={i === form.features.length - 1} onClick={() => moveFeature(i, 1)} className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-30">
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button type="button" aria-label="Quitar" onClick={() => removeFeature(i)} className="p-2 rounded-lg text-red-600 hover:bg-red-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={addFeature} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                <Plus className="w-4 h-4" aria-hidden="true" /> Agregar función
              </button>
            </div>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
