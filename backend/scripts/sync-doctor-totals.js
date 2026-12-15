/**
 * DEF-44: recalcula en cada perfil de médico el promedio, el total de reseñas y
 * las citas completadas (los muestra el perfil público y el directorio).
 *
 * Uso:
 *   node scripts/sync-doctor-totals.js            -> solo muestra qué cambiaría
 *   node scripts/sync-doctor-totals.js --apply    -> guarda los cambios
 *
 * Usa la base de datos de backend/.env. Para producción, solo con orden de Jonathan.
 */
require('dotenv').config({ path: process.env.ENV_FILE || '.env' });
const { DoctorProfile, sequelize } = require('../src/models');
const { syncDoctorTotals } = require('../src/services/reputationService');

(async () => {
  const apply = process.argv.includes('--apply');
  console.log(`Base: ${process.env.DB_USER}  Modo: ${apply ? 'GUARDAR' : 'solo mostrar'}`);
  const doctors = await DoctorProfile.findAll({ attributes: ['id'] });
  for (const { id } of doctors) {
    const t = await sequelize.transaction();
    try {
      const before = await DoctorProfile.findByPk(id, { transaction: t });
      const antes = `${before.averageRating}/${before.totalReviews}/${before.totalAppointments}`;
      await syncDoctorTotals(id, t);
      const after = await DoctorProfile.findByPk(id, { transaction: t });
      const despues = `${after.averageRating}/${after.totalReviews}/${after.totalAppointments}`;
      if (antes !== despues) console.log(`Perfil ${id} (${after.firstName}): ${antes} -> ${despues}`);
      if (apply) await t.commit(); else await t.rollback();
    } catch (e) {
      await t.rollback();
      console.error(`Perfil ${id}: ${e.message}`);
    }
  }
  await sequelize.close();
})();
