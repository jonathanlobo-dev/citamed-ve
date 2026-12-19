// src/jobs/subscriptionReminders.js
// Avisos diarios de vencimiento de la suscripción del médico (5, 3 y 1 día antes y al vencer).
// Sin SUBSCRIPTIONS_ENABLED=true no se programa ni se consulta nada.
const cron = require('node-cron');
const { logger } = require('../config/logger');
const { isSubscriptionsEnabled } = require('../utils/subscriptionState');

let running = false;
let isConfigured = false;

async function run(now = new Date()) {
  if (!isSubscriptionsEnabled() || running) return { sent: 0 };
  running = true;
  try {
    const result = await require('../services/subscriptionService').sendExpiryReminders(now);
    if (result.sent) logger.info(`[Suscripciones] ${result.sent} avisos de vencimiento enviados`);
    return result;
  } catch (err) {
    logger.error(`[Suscripciones] Error en la pasada: ${err.message}`);
    return { sent: 0 };
  } finally {
    running = false;
  }
}

function setupSubscriptionReminders() {
  if (isConfigured) return;
  if (!isSubscriptionsEnabled()) {
    logger.info('Avisos de suscripción apagados (SUBSCRIPTIONS_ENABLED no es true)');
    return;
  }
  cron.schedule('0 9 * * *', () => { run(); }, { timezone: 'America/Caracas' });
  isConfigured = true;
  logger.info('Avisos de vencimiento de suscripción programados: 9:00 hora de Caracas');
}

module.exports = { setupSubscriptionReminders, run };
