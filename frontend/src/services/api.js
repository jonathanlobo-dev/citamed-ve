/**
 * 🔌 API SERVICE - CITAMED.VE
 * Conexión con el backend en Express
 */

import axios from 'axios';
import toast from 'react-hot-toast';
import { withTurnstileHeader, afterProtectedRequest } from '../utils/turnstile';
import { shouldRetryRequest, isNetworkFailure, NETWORK_ERROR_MESSAGE } from '../utils/networkRetry';
import { hasStrippedMarkup, STRIPPED_MARKUP_MESSAGE } from '../utils/strippedMarkup';

// URL del backend (configurable por entorno, puerto 5000 en desarrollo)
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Crear instancia de axios con configuración base
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  // Con datos móviles una respuesta puede tardar: 20 s antes de darla por perdida
  timeout: 20000,
});

// Médico activo de la asistente: si aún no hay uno guardado (primera entrada), se toma el primer
// vínculo activo antes de enviar la petición, para que ninguna pantalla salga sin médico.
let actingDoctorPromise = null;
const resolveActingDoctor = () => {
  if (!actingDoctorPromise) {
    actingDoctorPromise = api.get('/assistants/my-doctors')
      .then((res) => {
        const first = (res.data?.data || []).find((l) => l.status === 'active');
        if (first) {
          localStorage.setItem('citamed_acting_doctor_id', String(first.doctorId));
          localStorage.setItem('citamed_acting_doctor_permissions', JSON.stringify({
            canAgenda: first.canAgenda,
            canPayments: first.canPayments,
            canVoidReceipts: first.canVoidReceipts
          }));
        }
        return first ? String(first.doctorId) : null;
      })
      .catch(() => null)
      .finally(() => { setTimeout(() => { actingDoctorPromise = null; }, 0); });
  }
  return actingDoctorPromise;
};

// Interceptor para agregar token JWT y X-Acting-Doctor en cada request
api.interceptors.request.use(
  async (config) => {
    const token = localStorage.getItem('citamed_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    withTurnstileHeader(config);

    // Aviso si el texto trae etiquetas HTML, que el servidor quita por seguridad
    const method = String(config.method || 'get').toLowerCase();
    if (method !== 'get' && config.data && typeof config.data === 'object' && hasStrippedMarkup(config.data)) {
      toast(STRIPPED_MARKUP_MESSAGE, { id: 'stripped-markup', icon: 'ℹ️' });
    }

    // Cabecera X-Acting-Doctor solo si el usuario es assistant y hay un médico activo guardado
    const savedUser = localStorage.getItem('citamed_user');
    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);
        if (user?.role === 'assistant') {
          let actingDoctorId = localStorage.getItem('citamed_acting_doctor_id');
          if (!actingDoctorId && !String(config.url || '').includes('/assistants')) {
            actingDoctorId = await resolveActingDoctor();
          }
          if (actingDoctorId) {
            config.headers['X-Acting-Doctor'] = actingDoctorId;
          }
        }
      } catch {
        // Ignorar error al parsear usuario guardado
      }
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor para manejar errores de respuesta
api.interceptors.response.use(
  (response) => {
    afterProtectedRequest(response.config);
    return response;
  },
  async (error) => {
    afterProtectedRequest(error.config);
    // Lectura cortada por la conexión: se reintenta una sola vez antes de avisar
    if (shouldRetryRequest(error)) {
      error.config.__citamedRetried = true;
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return api(error.config);
    }
    // Sin respuesta del servidor: mensaje claro en vez de "timeout of 20000ms exceeded"
    if (isNetworkFailure(error)) {
      error.message = NETWORK_ERROR_MESSAGE;
    }
    // "Error de validación" no dice qué falló: se reemplaza por el mensaje del primer campo (QA)
    const data = error.response?.data;
    if (error.response?.status === 400 && data && /^Error de validaci[oó]n/i.test(data.message || '')) {
      // Algunos validadores mandan { message } y otros el formato crudo de express-validator ({ msg })
      const first = Array.isArray(data.errors) ? data.errors.find((e) => e?.message || e?.msg) : null;
      if (first) data.message = first.message || first.msg;
    }
    if (error.response?.status === 401) {
      // Token expirado o inválido
      localStorage.removeItem('citamed_token');
      localStorage.removeItem('citamed_user');
      localStorage.removeItem('citamed_acting_doctor_id');
      localStorage.removeItem('citamed_acting_doctor_permissions');
      window.location.href = '/login';
    } else if (
      error.response?.status === 403 &&
      error.response?.data?.code === 'DOCTOR_NOT_VERIFIED'
    ) {
      // Médico aún sin verificar: se explica en lugar de dejar un botón que no hace nada
      toast.error(error.response.data.message, { id: 'doctor-not-verified', duration: 7000 });
    } else if (
      error.response?.status === 403 &&
      ['PLAN_REQUIRED', 'ASSISTANT_LIMIT_REACHED'].includes(error.response?.data?.code) &&
      !error.config?.silentPlanError
    ) {
      // Función o tope del plan: se dice claro en vez de dejar un botón que no responde
      toast.error(error.response.data.message, { id: 'plan-required', duration: 6000 });
    } else if (
      error.response?.status === 403 &&
      error.response?.data?.code === 'ACCOUNT_SUSPENDED'
    ) {
      // Cuenta suspendida
      localStorage.removeItem('citamed_token');
      localStorage.removeItem('citamed_user');
      localStorage.removeItem('citamed_acting_doctor_id');
      localStorage.removeItem('citamed_acting_doctor_permissions');
      sessionStorage.setItem(
        'citamed_suspended_message',
        'Tu cuenta está suspendida. Escríbenos a soporte si crees que es un error.'
      );
      window.location.href = '/login?suspended=1';
    }
    return Promise.reject(error);
  }
);

// ====================================
// 🔐 AUTH ENDPOINTS
// ====================================

export const authAPI = {
  // Registro de nuevo usuario
  register: (userData) => api.post('/auth/register', userData),
  
  // Login
  login: (credentials) => api.post('/auth/login', credentials),
  
  // Obtener perfil actual
  getProfile: () => api.get('/auth/profile'),
  
  // Logout
  logout: () => {
    localStorage.removeItem('citamed_token');
    localStorage.removeItem('citamed_user');
    localStorage.removeItem('citamed_acting_doctor_id');
    localStorage.removeItem('citamed_acting_doctor_permissions');
    return Promise.resolve();
  },
};

// ====================================
// 👨‍⚕️ DOCTORS ENDPOINTS
// ====================================

export const doctorsAPI = {
  // Obtener todos los médicos
  getAll: (params) => api.get('/doctors', { params }),
  
  // Obtener médico por ID
  getById: (id) => api.get(`/doctors/${id}`),
  
  // Obtener médicos por especialidad
  getBySpecialty: (specialtyId) => api.get(`/doctors/specialty/${specialtyId}`),
  
  // Buscar médicos
  search: (query) => api.get('/doctors/search', { params: { q: query } }),
};

// ====================================
// 👤 PATIENTS ENDPOINTS
// ====================================

export const patientsAPI = {
  // Obtener perfil del paciente
  getProfile: () => api.get('/patients/profile'),
  
  // Actualizar perfil
  updateProfile: (data) => api.put('/patients/profile', data),
};

// ====================================
// 📅 APPOINTMENTS ENDPOINTS
// ====================================

export const appointmentsAPI = {
  // Crear nueva cita
  create: (appointmentData) => api.post('/appointments', appointmentData),
  
  // Obtener todas las citas del usuario
  getAll: () => api.get('/appointments'),
  
  // Obtener cita por ID
  getById: (id) => api.get(`/appointments/${id}`),
  
  // Cancelar cita
  cancel: (id) => api.delete(`/appointments/${id}`),
  
  // Actualizar estado de cita
  updateStatus: (id, status) => api.patch(`/appointments/${id}/status`, { status }),
};

// ====================================
// 🏥 SPECIALTIES ENDPOINTS
// ====================================

export const specialtiesAPI = {
  // Obtener todas las especialidades
  getAll: () => api.get('/specialties'),
  
  // Buscar especialidades
  search: (query) => api.get('/specialties/search', { params: { q: query } }),
};

// ====================================
// 🏥 PROFILES ENDPOINTS
// ====================================

export const profilesAPI = {
  // Obtener perfil por ID
  getById: (id) => api.get(`/profiles/${id}`),
  
  // Actualizar perfil
  update: (id, data) => api.put(`/profiles/${id}`, data),
};

// ====================================
// ❤️ HEALTH CHECK
// ====================================

export const healthAPI = {
  // Verificar que el backend está funcionando
  check: () => api.get('/health'),
  
  // Test de base de datos
  dbTest: () => api.get('/db-test'),
};

// Exportar instancia de axios por si se necesita
export default api;