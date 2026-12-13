/**
 * plansService.js - CitaMed
 * Planes de suscripción del médico para pantallas públicas (la landing los usará más adelante).
 */

import api from './api';

/**
 * Planes activos y ordenados. Cada uno trae priceMonthlyUsd, annualMonths,
 * annualTotalUsd (precio mensual por annualMonths) y annualSavingsUsd (frente a 12 meses).
 */
export async function getPublicPlans() {
  const res = await api.get('/public/plans');
  return res.data?.data || [];
}

const plansService = { getPublicPlans };
export default plansService;
