/**
 * migrate-plan-receipts.js - CitaMed
 * Recibo del pago de un plan: número, código verificable y nombre de quien pagó, en subscription_payments
 * (la tabla ya tiene RLS). Solo agrega columnas. Idempotente.
 * Corre contra Pruebas. Contra producción solo con --produccion, con orden de Jonathan y antes de liberar el código.
 */
const path = require('path');

const prod = process.argv.includes('--produccion');
require('dotenv').config({ path: path.resolve(__dirname, prod ? '../.env.production' : '../.env'), override: true });
const db = require('../src/models');

async function migrate() {
  try {
    const expected = prod ? 'bkrazdkdnpqgqgjrmmyy' : 'bvdjfxihcohexgvtyhto';
    if (!(process.env.DB_USER || '').endsWith(expected)) throw new Error('la base configurada no es la esperada');
    const q = (sql) => db.sequelize.query(sql);
    await q('ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS receipt_number VARCHAR(30);');
    await q('ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS verification_code VARCHAR(32);');
    await q('ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS payer_name VARCHAR(200);');
    await q('CREATE UNIQUE INDEX IF NOT EXISTS uniq_subscription_payments_receipt ON subscription_payments (receipt_number);');
    await q('CREATE UNIQUE INDEX IF NOT EXISTS uniq_subscription_payments_code ON subscription_payments (verification_code);');
    const [r] = await q("SELECT relrowsecurity AS rls FROM pg_class WHERE oid = 'subscription_payments'::regclass");
    console.log(`Migración lista en ${prod ? 'PRODUCCIÓN' : 'Pruebas'}. RLS: ${r[0].rls}`);
  } catch (err) {
    console.error('La migración falló:', err.message);
    process.exitCode = 1;
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();
module.exports = migrate;
