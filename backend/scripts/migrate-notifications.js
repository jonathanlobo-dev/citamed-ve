/**
 * migrate-notifications.js - CitaMed
 * Bandeja de avisos (campanita) de paciente y médico.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');

async function migrate() {
  try {
    await db.sequelize.authenticate();
    await db.sequelize.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        "userId" INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(40) NOT NULL DEFAULT 'general',
        title VARCHAR(150) NOT NULL,
        body VARCHAR(500) NOT NULL DEFAULT '',
        url VARCHAR(300),
        read BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications ("userId", "createdAt" DESC);
      ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
    `);
    console.log('Tabla notifications lista (con RLS).');
  } catch (err) {
    console.error('La migración falló:', err.message);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();
module.exports = migrate;
