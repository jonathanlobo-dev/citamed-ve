/* global __BUILD_BRANCH__ */
/**
 * features.js - CITAMED.VE
 * Interruptores de funciones por entrega.
 *
 * Producción se construye desde la rama master y solo muestra lo ya entregado al cliente.
 * Pruebas (rama dev) y el entorno local muestran todo lo que está en construcción.
 * Para liberar una función en producción: pasar su valor a true en RELEASED_IN_PRODUCTION.
 * También se puede forzar con VITE_FEATURE_<NOMBRE>=true|false en las variables del build.
 */

const RELEASED_IN_PRODUCTION = {
  AI: true, // IA en el Espacio Clínico (liberada)
  SUPERADMIN: true, // Panel de superadministración (liberado)
  PWA: true, // App instalable (liberada el 22/11)
  ASSISTANT: true, // Asistente del médico (liberada)
  PUBLIC_PAGE: true, // Página pública del médico con enlace propio (liberada)
  WA_CONFIRM: true, // Confirmar o cancelar cita desde WhatsApp (liberada)
  AI_PATIENT_INSTRUCTIONS: true, // Indicaciones para el paciente con IA; el médico las revisa antes de guardarlas (liberada 19/12)
  EXCEL_IMPORT: true, // Importar pacientes desde Excel (liberada)
  DOCTOR_REPORTS: true, // Reportes del médico: ingresos, egresos y utilidad (liberado 22/11)
  GUEST_BOOKING: true, // Primera cita sin registro (liberado 22/11; el servidor también pide GUEST_BOOKING_ENABLED=true)
  SUBSCRIPTION_PLANS: true, // Planes de suscripción del médico y su edición en el superadmin (liberado 19/12)
  PLAN_LIMITS: true, // Ocultar y bloquear funciones del plan Pro a médicos del plan Básico (liberado 19/12; el servidor también pide PLAN_LIMITS_ENABLED=true)
  LANDING_V2: true, // Portada nueva con planes y precios (liberada el 19/12; precios confirmados por Jonathan)
  SUBSCRIPTIONS: true // Suscripción del médico con 15 días de prueba, Mi plan, pagos y recibos (liberada 19/12; el servidor también pide SUBSCRIPTIONS_ENABLED=true)
};

const branch = typeof __BUILD_BRANCH__ !== 'undefined' ? __BUILD_BRANCH__ : 'local';
export const isProductionBuild = branch === 'master' || branch === 'main';

function flag(name) {
  const override = import.meta.env[`VITE_FEATURE_${name}`];
  if (override === 'true') return true;
  if (override === 'false') return false;
  return isProductionBuild ? RELEASED_IN_PRODUCTION[name] : true;
}

export const FEATURES = {
  ai: flag('AI'),
  superadmin: flag('SUPERADMIN'),
  pwa: flag('PWA'),
  assistant: flag('ASSISTANT'),
  publicPage: flag('PUBLIC_PAGE'),
  waConfirm: flag('WA_CONFIRM'),
  aiPatientInstructions: flag('AI_PATIENT_INSTRUCTIONS'),
  excelImport: flag('EXCEL_IMPORT'),
  doctorReports: flag('DOCTOR_REPORTS'),
  guestBooking: flag('GUEST_BOOKING'),
  subscriptionPlans: flag('SUBSCRIPTION_PLANS'),
  planLimits: flag('PLAN_LIMITS'),
  landingV2: flag('LANDING_V2'),
  subscriptions: flag('SUBSCRIPTIONS')
};

// Secciones que todavía no existen de verdad (módulos MarketMed, Telemedicina y Citamed Paga,
// clínicas y seguros). Se ocultan en todos los entornos hasta que estén hechas.
export const SHOW_UNBUILT_SECTIONS = import.meta.env.VITE_SHOW_UNBUILT_SECTIONS === 'true';
