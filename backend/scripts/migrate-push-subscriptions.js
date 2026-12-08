/**
 * migrate-push-subscriptions.js - CitaMed
 * Tabla de suscripciones a notificaciones push (una por equipo y navegador).
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');

async function migrate() {
  try {
    await db.sequelize.authenticate();
    await db.sequelize.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id SERIAL PRIMARY KEY,
        "userId" INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh VARCHAR(200) NOT NULL,
        auth VARCHAR(100) NOT NULL,
        "userAgent" VARCHAR(300),
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions ("userId");
      ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
    `);
    console.log('Tabla push_subscriptions lista (con RLS).');
  } catch (err) {
    console.error('La migración falló:', err.message);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();
module.exports = migrate;
