/**
 * subscriptionService.js - CitaMed
 * Suscripción del médico: estado, reporte de pago y, para el admin, revisión de pagos y datos de pago.
 */
import api from './api';

export const getMySubscription = async () => (await api.get('/subscription')).data?.data || { enabled: false };
export const reportPayment = async (body) => (await api.post('/subscription/payments', body)).data?.data;
export const downloadMyReceipt = async (id) => (await api.get(`/subscription/payments/${id}/receipt`, { responseType: 'blob' })).data;

export const adminDownloadReceipt = async (id) => (await api.get(`/admin/subscriptions/payments/${id}/receipt`, { responseType: 'blob' })).data;
export const adminResendReceipt = async (id) => api.post(`/admin/subscriptions/payments/${id}/receipt/email`);
export const adminListPayments = async (status = 'pending') => (await api.get('/admin/subscriptions/payments', { params: { status } })).data?.data;
export const adminApprovePayment = async (id) => (await api.post(`/admin/subscriptions/payments/${id}/approve`)).data?.data;
export const adminRejectPayment = async (id, reason) => (await api.post(`/admin/subscriptions/payments/${id}/reject`, { reason })).data?.data;
export const adminGetDoctorSubscription = async (doctorId) => (await api.get(`/admin/subscriptions/doctors/${doctorId}`)).data?.data;
export const adminGetPaymentInfo = async () => (await api.get('/admin/subscriptions/payment-info')).data?.data || {};
export const adminSavePaymentInfo = async (body) => (await api.put('/admin/subscriptions/payment-info', body)).data?.data;

export default {
  getMySubscription, reportPayment, downloadMyReceipt, adminDownloadReceipt, adminResendReceipt, adminListPayments, adminApprovePayment, adminRejectPayment,
  adminGetDoctorSubscription, adminGetPaymentInfo, adminSavePaymentInfo
};
