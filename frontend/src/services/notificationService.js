// Bandeja de avisos (campanita) de paciente y médico.
import api from './api';

export const getNotifications = async () => (await api.get('/notifications')).data?.data || { items: [], unread: 0 };
export const markNotificationRead = (id) => api.put(`/notifications/${id}/read`);
export const markAllNotificationsRead = () => api.put('/notifications/read-all');
export const deleteNotification = (id) => api.delete(`/notifications/${id}`);
