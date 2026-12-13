/**
 * plans.js - CitaMed
 * Cálculo y validación de los planes de suscripción del médico.
 * Anual: se paga como N meses (por defecto 10) y el ahorro es lo que se deja de pagar frente a 12 meses.
 */

const { normalizeLimits, validateLimitsInput } = require('./planAccess');

const DEFAULT_ANNUAL_MONTHS = 10;
const MAX_FEATURES = 30;
const MAX_FEATURE_LENGTH = 200;

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function computeAnnual(priceMonthlyUsd, annualMonths = DEFAULT_ANNUAL_MONTHS) {
  const price = Number(priceMonthlyUsd) || 0;
  const months = Number.isInteger(Number(annualMonths)) ? Number(annualMonths) : DEFAULT_ANNUAL_MONTHS;
  return {
    annualTotalUsd: round2(price * months),
    annualSavingsUsd: round2(price * (12 - months))
  };
}

// Forma que se entrega por la API (el decimal de Postgres llega como texto)
function serializePlan(plan) {
  const p = typeof plan.toJSON === 'function' ? plan.toJSON() : plan;
  const priceMonthlyUsd = round2(p.priceMonthlyUsd);
  return {
    id: p.id,
    name: p.name,
    description: p.description || '',
    priceMonthlyUsd,
    annualMonths: p.annualMonths,
    ...computeAnnual(priceMonthlyUsd, p.annualMonths),
    features: Array.isArray(p.features) ? p.features : [],
    limits: normalizeLimits(p.limits),
    isPopular: !!p.isPopular,
    active: !!p.active,
    sortOrder: p.sortOrder
  };
}

/**
 * Valida el cuerpo de la edición. Solo revisa los campos que vienen.
 * @returns {{ errors: string[], values: object }}
 */
function validatePlanUpdate(body = {}) {
  const errors = [];
  const values = {};

  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 80) errors.push('El nombre es obligatorio (máximo 80 caracteres).');
    else values.name = name;
  }

  if (body.description !== undefined) {
    if (body.description !== null && typeof body.description !== 'string') errors.push('La descripción debe ser texto.');
    else values.description = (body.description || '').trim().slice(0, 500);
  }

  if (body.priceMonthlyUsd !== undefined) {
    const price = typeof body.priceMonthlyUsd === 'string' && body.priceMonthlyUsd.trim() === ''
      ? NaN
      : Number(body.priceMonthlyUsd);
    if (!Number.isFinite(price) || price < 0 || price > 100000) errors.push('El precio mensual debe ser un número mayor o igual a 0.');
    else values.priceMonthlyUsd = round2(price);
  }

  if (body.annualMonths !== undefined) {
    const months = Number(body.annualMonths);
    if (!Number.isInteger(months) || months < 1 || months > 12) errors.push('Los meses del plan anual deben ser un entero entre 1 y 12.');
    else values.annualMonths = months;
  }

  if (body.features !== undefined) {
    if (!Array.isArray(body.features) || body.features.some((f) => typeof f !== 'string')) {
      errors.push('Las funciones deben ser una lista de textos.');
    } else {
      const list = body.features.map((f) => f.trim()).filter(Boolean);
      if (list.length > MAX_FEATURES) errors.push(`Máximo ${MAX_FEATURES} funciones por plan.`);
      else if (list.some((f) => f.length > MAX_FEATURE_LENGTH)) errors.push(`Cada función admite máximo ${MAX_FEATURE_LENGTH} caracteres.`);
      else values.features = list;
    }
  }

  if (body.limits !== undefined) {
    const r = validateLimitsInput(body.limits);
    if (r.errors.length) errors.push(...r.errors);
    else values.limits = r.values;
  }

  for (const key of ['isPopular', 'active']) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== 'boolean') errors.push(`${key} debe ser verdadero o falso.`);
      else values[key] = body[key];
    }
  }

  if (body.sortOrder !== undefined) {
    const order = Number(body.sortOrder);
    if (!Number.isInteger(order) || order < 0 || order > 1000) errors.push('El orden debe ser un entero entre 0 y 1000.');
    else values.sortOrder = order;
  }

  return { errors, values };
}

module.exports = { DEFAULT_ANNUAL_MONTHS, computeAnnual, serializePlan, validatePlanUpdate };
