/**
 * usePlanLimits - CitaMed
 * Límites efectivos del plan del médico (plan + excepciones del admin), leídos de GET /doctors/me.
 * Con FEATURES.planLimits apagado devuelve siempre "todo permitido" y no pide nada al servidor.
 * El plan se guarda a nivel de módulo: se pide una sola vez por sesión de la página y se actualiza
 * cuando useDoctorProfile recibe el perfil (setDoctorPlan).
 */
import { useEffect, useSyncExternalStore } from 'react';
import { FEATURES } from '../config/features';
import { useAuth } from '../context/AuthContext';
import { getMyProfile } from '../services/doctorService';
import { featureAllowed, resolveLimits } from '../utils/planLimits';

let state = { userId: null, plan: null, status: 'idle' }; // idle | loading | ready | failed
let loadingPromise = null;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const getSnapshot = () => state;

/** Lo llama useDoctorProfile cuando ya trae el perfil propio (evita una petición extra). */
export function setDoctorPlan(plan) {
  if (!plan) return;
  let userId = null;
  try { userId = JSON.parse(localStorage.getItem('citamed_user') || 'null')?.id ?? null; } catch { /* sin sesión guardada */ }
  state = { userId, plan, status: 'ready' };
  emit();
}

export function resetDoctorPlan() {
  state = { userId: null, plan: null, status: 'idle' };
  loadingPromise = null;
  emit();
}

function load(userId) {
  if (loadingPromise) return loadingPromise;
  state = { userId, plan: null, status: 'loading' };
  emit();
  loadingPromise = getMyProfile()
    .then((res) => {
      state = { userId, plan: res?.data?.plan || null, status: res?.data?.plan ? 'ready' : 'failed' };
    })
    .catch(() => { state = { userId, plan: null, status: 'failed' }; })
    .finally(() => { loadingPromise = null; emit(); });
  return loadingPromise;
}

export default function usePlanLimits() {
  const { user } = useAuth();
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  const enabled = FEATURES.planLimits && ['doctor', 'assistant'].includes(user?.role);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!enabled) return;
    if (state.userId !== userId) {
      // Otra cuenta en el mismo navegador: se descarta el plan anterior
      loadingPromise = null;
      state = { userId, plan: null, status: 'idle' };
    }
    if (state.status === 'idle') load(userId);
  }, [enabled, userId]);

  const stale = enabled && snap.userId !== userId;
  const status = stale ? 'idle' : snap.status;
  const ready = !enabled || status === 'ready' || status === 'failed';
  const limits = resolveLimits({ enabled: enabled && ready, plan: stale ? null : snap.plan, failed: status === 'failed' });

  return {
    enabled,
    ready,
    plan: stale ? null : snap.plan,
    limits,
    can: (feature) => (enabled ? ready && featureAllowed(limits, feature) : true)
  };
}

/** Atajo para una sola función: { allowed, ready } */
export function usePlanFeature(feature) {
  const { enabled, ready, can } = usePlanLimits();
  return { enabled, ready, allowed: can(feature) };
}
