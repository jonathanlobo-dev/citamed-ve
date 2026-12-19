/**
 * migrate-subscriptions.js - CitaMed
 * Suscripción del médico con 15 días de prueba.
 *  - doctor_subscriptions: una fila por médico (user_id único). Sin fila = cuenta anterior, acceso completo.
 *  - subscription_payments: pagos que reporta el médico y revisa el admin. Un solo pago pendiente por médico
 *    (índice único parcial).
 * Ambas con ENABLE ROW LEVEL SECURITY. No toca tablas existentes.
 * Idempotente. Solo corre contra la base de Pruebas. En producción se aplica su SQL a mano, con orden de
 * Jonathan, ANTES de liberar el código que lo usa (y antes de encender SUBSCRIPTIONS_ENABLED).
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');

async function migrate() {
  try {
    if (!(process.env.DB_USER || '').endsWith('bvdjfxihcohexgvtyhto')) {
      console.error('ABORTADO: Esta migración solo debe ejecutarse contra la base de Pruebas (bvdjfxihcohexgvtyhto).');
      process.exit(1);
    }
    await db.sequelize.authenticate();
    const q = (sql) => db.sequelize.query(sql);

    await q(`
      CREATE TABLE IF NOT EXISTS doctor_subscriptions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        trial_started_at TIMESTAMPTZ NOT NULL,
        trial_ends_at TIMESTAMPTZ NOT NULL,
        plan_id VARCHAR(40) REFERENCES plans(id),
        previous_plan_id VARCHAR(40) REFERENCES plans(id),
        billing_cycle VARCHAR(10) CHECK (billing_cycle IN ('monthly', 'annual')),
        current_period_start TIMESTAMPTZ,
        current_period_end TIMESTAMPTZ,
        grace_started_at TIMESTAMPTZ,
        grace_for_end TIMESTAMPTZ,
        last_reminder VARCHAR(60),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (trial_ends_at > trial_started_at)
      );`);
    await q('ALTER TABLE doctor_subscriptions ENABLE ROW LEVEL SECURITY;');

    await q(`
      CREATE TABLE IF NOT EXISTS subscription_payments (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        plan_id VARCHAR(40) NOT NULL REFERENCES plans(id),
        billing_cycle VARCHAR(10) NOT NULL CHECK (billing_cycle IN ('monthly', 'annual')),
        method VARCHAR(20) NOT NULL CHECK (method IN ('pago_movil', 'transferencia', 'zelle')),
        reference VARCHAR(80) NOT NULL,
        paid_at DATE NOT NULL,
        expected_amount_usd NUMERIC(10,2) NOT NULL CHECK (expected_amount_usd >= 0),
        reported_amount NUMERIC(12,2) NOT NULL CHECK (reported_amount > 0),
        reported_currency VARCHAR(3) NOT NULL DEFAULT 'USD' CHECK (reported_currency IN ('USD', 'VES')),
        exchange_rate NUMERIC(14,4),
        status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at TIMESTAMPTZ,
        reject_reason VARCHAR(300),
        period_start TIMESTAMPTZ,
        period_end TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`);
    await q('ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(14,4);');
    await q('ALTER TABLE subscription_payments ENABLE ROW LEVEL SECURITY;');
    await q(`CREATE UNIQUE INDEX IF NOT EXISTS uniq_subscription_payments_one_pending
             ON subscription_payments (user_id) WHERE status = 'pending';`);
    await q('CREATE INDEX IF NOT EXISTS idx_subscription_payments_status ON subscription_payments (status, created_at);');
    await q('CREATE INDEX IF NOT EXISTS idx_subscription_payments_user ON subscription_payments (user_id, created_at DESC);');

    console.log('Migración lista (doctor_subscriptions y subscription_payments, con RLS).');
  } catch (err) {
    console.error('La migración falló:', err.message);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();
module.exports = migrate;
