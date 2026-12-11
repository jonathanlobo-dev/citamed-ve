/**
 * migrate-doctor-cedula.js - CitaMed
 * Cédula del médico en doctor_profiles (tipo V o E y número), única por tipo y número.
 * La tabla ya tiene RLS; solo se agregan columnas.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');

async function migrate() {
  try {
    await db.sequelize.authenticate();
    await db.sequelize.query(`
      ALTER TABLE doctor_profiles ADD COLUMN IF NOT EXISTS cedula_type VARCHAR(1);
      ALTER TABLE doctor_profiles ADD COLUMN IF NOT EXISTS cedula_number VARCHAR(12);
      CREATE UNIQUE INDEX IF NOT EXISTS doctor_profiles_cedula_unique
        ON doctor_profiles (cedula_type, cedula_number) WHERE cedula_number IS NOT NULL;
      ALTER TABLE doctor_profiles ENABLE ROW LEVEL SECURITY;
    `);
    console.log('Columnas de cédula del médico listas (doctor_profiles, con RLS).');
  } catch (err) {
    console.error('La migración falló:', err.message);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();
module.exports = migrate;
