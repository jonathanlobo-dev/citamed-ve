/**
 * migrate-public-theme.js - CITAMED.VE
 * Estilo elegido por el médico para su página pública (citamed, lila o sobrio).
 * Solo corre contra la base de Pruebas. En producción se aplica su SQL a mano ANTES de liberar el código.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');

const SQL = [
  `ALTER TABLE doctor_profiles
    ADD COLUMN IF NOT EXISTS "publicTheme" VARCHAR(20) NOT NULL DEFAULT 'citamed';`
];

async function migrate() {
  try {
    if (!(process.env.DB_USER || '').endsWith('bvdjfxihcohexgvtyhto')) {
      console.error('ABORTADO: Esta migración solo debe ejecutarse contra la base de Pruebas (bvdjfxihcohexgvtyhto).');
      process.exit(1);
    }
    await db.sequelize.authenticate();
    for (const sql of SQL) await db.sequelize.query(sql);
    console.log('  Estilo de la página pública: columna creada/verificada');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();

module.exports = migrate;
