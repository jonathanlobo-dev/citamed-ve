/**
 * migrate-doctor-signatures.js - CITAMED.VE
 * Firma, sello y logo del médico, y encabezado fijo del récipe al emitirlo.
 * Solo corre contra la base de Pruebas. En producción se aplica su SQL a mano ANTES de liberar el código.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');

const SQL = [
  `CREATE TABLE IF NOT EXISTS doctor_signature_images (
    id SERIAL PRIMARY KEY,
    doctor_id INTEGER NOT NULL REFERENCES users(id),
    kind VARCHAR(10) NOT NULL CHECK (kind IN ('signature', 'seal', 'logo')),
    image BYTEA NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS doctor_signature_images_active_idx
    ON doctor_signature_images (doctor_id, kind) WHERE active;`,
  // Base de Pruebas: la tabla se creó antes de agregar el logo
  'ALTER TABLE doctor_signature_images DROP CONSTRAINT IF EXISTS doctor_signature_images_kind_check;',
  `ALTER TABLE doctor_signature_images ADD CONSTRAINT doctor_signature_images_kind_check
    CHECK (kind IN ('signature', 'seal', 'logo'));`,
  'ALTER TABLE doctor_signature_images ENABLE ROW LEVEL SECURITY;',
  `ALTER TABLE prescriptions
    ADD COLUMN IF NOT EXISTS signature_image_id INTEGER REFERENCES doctor_signature_images(id),
    ADD COLUMN IF NOT EXISTS seal_image_id INTEGER REFERENCES doctor_signature_images(id),
    ADD COLUMN IF NOT EXISTS issued_header JSONB;`,
  `ALTER TABLE medical_documents
    ADD COLUMN IF NOT EXISTS signature_image_id INTEGER REFERENCES doctor_signature_images(id),
    ADD COLUMN IF NOT EXISTS seal_image_id INTEGER REFERENCES doctor_signature_images(id);`
];

async function migrate() {
  try {
    if (!(process.env.DB_USER || '').endsWith('bvdjfxihcohexgvtyhto')) {
      console.error('ABORTADO: Esta migración solo debe ejecutarse contra la base de Pruebas (bvdjfxihcohexgvtyhto).');
      process.exit(1);
    }
    await db.sequelize.authenticate();
    for (const sql of SQL) await db.sequelize.query(sql);
    console.log('  Firma y sello: tabla y columnas creadas/verificadas');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();

module.exports = migrate;
