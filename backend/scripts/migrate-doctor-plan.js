/**
 * migrate-doctor-plan.js - CitaMed
 * Plan de cada médico y límites de cada plan.
 *  - doctor_profiles.plan_id (por defecto 'basico'). Los médicos que ya existen quedan en 'pro'
 *    para no quitarles nada de golpe al encender PLAN_LIMITS_ENABLED.
 *  - doctor_profiles.plan_overrides (JSONB, {}): excepciones por médico que pisan el plan.
 *  - plans.limits (JSONB): basico = IA 30/mes, 0 asistentes, sin reportes ni estilo;
 *    pro = IA 200/mes, 2 asistentes, reportes y estilo.
 *  - Quita la columna plans.entitlements de una versión anterior de esta migración (si existe).
 * Idempotente: se puede correr varias veces; no cambia el plan de un médico que ya tenía plan_id ni
 * pisa límites ya editados. Solo corre contra la base de Pruebas. En producción se aplica su SQL a
 * mano, con orden de Jonathan, ANTES de liberar el código que lo usa.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');
const { INITIAL_LIMITS } = require('../src/utils/planAccess');

async function migrate() {
  try {
    if (!(process.env.DB_USER || '').endsWith('bvdjfxihcohexgvtyhto')) {
      console.error('ABORTADO: Esta migración solo debe ejecutarse contra la base de Pruebas (bvdjfxihcohexgvtyhto).');
      process.exit(1);
    }
    await db.sequelize.authenticate();

    // 1. Límites por plan (solo se siembran si todavía están vacíos: no se pisa lo que edite el superadmin)
    await db.sequelize.query(`ALTER TABLE plans ADD COLUMN IF NOT EXISTS limits JSONB NOT NULL DEFAULT '{}'::jsonb;`);
    for (const [id, limits] of Object.entries(INITIAL_LIMITS)) {
      await db.sequelize.query(
        `UPDATE plans SET limits = CAST(:limits AS jsonb), updated_at = NOW() WHERE id = :id AND limits = '{}'::jsonb`,
        { replacements: { id, limits: JSON.stringify(limits) } }
      );
    }
    await db.sequelize.query(`ALTER TABLE plans DROP COLUMN IF EXISTS entitlements;`);

    // 2. Plan del médico. Si la columna no existía, los médicos actuales pasan a 'pro'.
    const [exists] = await db.sequelize.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'doctor_profiles' AND column_name = 'plan_id'`
    );
    if (exists.length === 0) {
      await db.sequelize.query(`ALTER TABLE doctor_profiles ADD COLUMN plan_id VARCHAR(40) NOT NULL DEFAULT 'basico';`);
      const [, meta] = await db.sequelize.query(`UPDATE doctor_profiles SET plan_id = 'pro';`);
      console.log(`  Médicos existentes pasados a plan Pro: ${meta?.rowCount ?? '?'}`);
    } else {
      console.log('  doctor_profiles.plan_id ya existía: no se tocaron los planes de los médicos');
    }
    await db.sequelize.query(`ALTER TABLE doctor_profiles ADD COLUMN IF NOT EXISTS plan_overrides JSONB NOT NULL DEFAULT '{}'::jsonb;`);
    await db.sequelize.query(`CREATE INDEX IF NOT EXISTS idx_doctor_profiles_plan_id ON doctor_profiles (plan_id);`);
    console.log('Migración lista (plans.limits, doctor_profiles.plan_id y plan_overrides).');
  } catch (err) {
    console.error('La migración falló:', err.message);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();
module.exports = migrate;
