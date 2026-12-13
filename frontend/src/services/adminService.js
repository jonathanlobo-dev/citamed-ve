/**
 * adminService.js - CITAMED.VE
 * M01 / Semana 7 - Servicio de API para el panel de Superadministración
 */

import api from './api';

export const adminService = {
  /**
   * Solicitudes de cambio de datos protegidos (nombre, cédula, MPPS)
   */
  async getChangeRequests({ status = 'pending', page = 1, limit = 25 } = {}) {
    const res = await api.get('/admin/change-requests', { params: { status, page, limit } });
    return res.data;
  },

  async reviewChangeRequest(id, { decision, note }) {
    const res = await api.put(`/admin/change-requests/${id}/review`, { decision, note });
    return res.data;
  },

  /**
   * Obtiene métricas y resumen general de la plataforma
   */
  async getOverview() {
    const res = await api.get('/admin/overview');
    return res.data;
  },

  /**
   * Lista usuarios con filtros de búsqueda, rol, estado y paginación
   */
  async getUsers({ search = '', role = '', status = '', page = 1, limit = 15 } = {}) {
    const params = {};
    if (search) params.search = search;
    if (role && role !== 'all') params.role = role;
    if (status && status !== 'all') params.status = status;
    if (page) params.page = page;
    if (limit) params.limit = limit;

    const res = await api.get('/admin/users', { params });
    return res.data;
  },

  /**
   * Obtiene el detalle completo de un usuario por su ID
   */
  async getUserById(id) {
    const res = await api.get(`/admin/users/${id}`);
    return res.data;
  },

  /**
   * Actualiza el estado de activación/suspensión de un usuario
   */
  async updateUserStatus(id, { isActive, reason }) {
    const res = await api.put(`/admin/users/${id}/status`, { isActive, reason });
    return res.data;
  },

  /**
   * Lista médicos con filtros de búsqueda, verificación KYC, estado y paginación
   */
  async getDoctors({ search = '', verification = '', status = '', page = 1, limit = 15 } = {}) {
    const params = {};
    if (search) params.search = search;
    if (verification && verification !== 'all') params.verification = verification;
    if (status && status !== 'all') params.status = status;
    if (page) params.page = page;
    if (limit) params.limit = limit;

    const res = await api.get('/admin/doctors', { params });
    return res.data;
  },

  /**
   * Obtiene la configuración de IA (proveedores, transcripción, límites y env flags)
   */
  async getAiConfig() {
    const res = await api.get('/admin/ai/config');
    return res.data;
  },

  /**
   * Actualiza la configuración de IA
   */
  async updateAiConfig(config) {
    const res = await api.put('/admin/ai/config', config);
    return res.data;
  },

  /**
   * Prueba conectividad de un proveedor o modelo de IA
   */
  async testAiConnection({ kind = 'text', provider, model, apiKey, entryId }) {
    const res = await api.post('/admin/ai/test', {
      kind,
      provider,
      model,
      ...(apiKey ? { apiKey } : {}),
      ...(entryId ? { entryId } : {})
    });
    return res.data;
  },

  /**
   * Consulta los modelos soportados por un proveedor (vía POST para no exponer llaves en URL)
   */
  async getAiModels({ provider, entryId, apiKey }) {
    const res = await api.post('/admin/ai/models', {
      provider,
      ...(entryId ? { entryId } : {}),
      ...(apiKey ? { apiKey } : {})
    });
    return res.data;
  },

  /**
   * Obtiene estadísticas de uso de IA de los últimos N días
   */
  async getAiUsage({ days = 30 } = {}) {
    const res = await api.get('/admin/ai/usage', { params: { days } });
    return res.data;
  },

  /**
   * Tasa oficial BCV: vigente e historial
   */
  async getExchangeRate() {
    const res = await api.get('/admin/exchange-rate');
    return res.data;
  },

  /**
   * Fuerza la consulta de la tasa a las fuentes externas
   */
  async syncExchangeRate() {
    const res = await api.post('/admin/exchange-rate/sync');
    return res.data;
  },

  /**
   * Corrige la tasa a mano (se conserva 12 horas)
   */
  async setExchangeRateManual(rate, pair = 'USD/VES') {
    const res = await api.post('/admin/exchange-rate/manual', { rate, pair });
    return res.data;
  },

  /**
   * Planes de suscripción del médico (todos, también los inactivos)
   */
  async getPlans() {
    const res = await api.get('/admin/plans');
    return res.data;
  },

  async updatePlan(id, payload) {
    const res = await api.put(`/admin/plans/${encodeURIComponent(id)}`, payload);
    return res.data;
  },

  /** Plan de un médico y sus excepciones de límites */
  async getDoctorPlan(doctorId) {
    const res = await api.get(`/admin/doctors/${doctorId}/plan`);
    return res.data;
  },

  /** payload: { planId?, overrides? } (en overrides, null quita la excepción) */
  async updateDoctorPlan(doctorId, payload) {
    const res = await api.put(`/admin/doctors/${doctorId}/plan`, payload);
    return res.data;
  }
};

export default adminService;
