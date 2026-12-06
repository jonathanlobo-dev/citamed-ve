/**
 * migrate-directory-test-accounts.js - CitaMed
 * 06/12/2026: el trigger de la base volvía a meter en el directorio a las cuentas de prueba
 * (el filtro de syncSearchCache en el servidor quedaba sin efecto). Ahora el trigger aplica
 * las mismas reglas de correo y saca del directorio a las que ya estaban.
 * Aplicada en dev y producción el 06/12 por orden de Jonathan.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');

const SQL = `
CREATE OR REPLACE FUNCTION trigger_update_search_cache() RETURNS trigger AS $$
DECLARE
  v_doctor_id INTEGER;
  v_email TEXT;
BEGIN
  IF TG_TABLE_NAME = 'doctor_profiles' THEN
    v_doctor_id := COALESCE(NEW."userId", OLD."userId");
  ELSIF TG_TABLE_NAME = 'doctor_specialties' THEN
    SELECT "userId" INTO v_doctor_id FROM doctor_profiles
    WHERE id = COALESCE(NEW.doctor_profile_id, OLD.doctor_profile_id);
  ELSE
    v_doctor_id := COALESCE(NEW.id, OLD.id);
  END IF;

  IF v_doctor_id IS NOT NULL THEN
    -- Cuentas de prueba fuera del directorio (mismas reglas que syncSearchCache del servidor)
    SELECT lower(email) INTO v_email FROM users WHERE id = v_doctor_id;
    IF v_email IS NOT NULL
       AND v_email NOT IN ('doctor@citamed.ve', 'paciente@citamed.ve', 'proveedor@citamed.ve', 'admin@citamed.ve')
       AND (v_email LIKE '%@test%' OR v_email LIKE '%@example%' OR v_email LIKE '%@mock%'
            OR v_email LIKE '%@citamed.ve%' OR v_email LIKE '%fake%' OR v_email LIKE '%demo%'
            OR v_email LIKE '%prueba%' OR v_email LIKE '%localhost%') THEN
      DELETE FROM doctor_search_cache WHERE doctor_id = v_doctor_id;
    ELSE
      PERFORM update_doctor_search_cache(v_doctor_id);
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Saca del directorio a las cuentas de prueba que ya estaban
DELETE FROM doctor_search_cache c USING users u
WHERE u.id = c.doctor_id
  AND lower(u.email) NOT IN ('doctor@citamed.ve', 'paciente@citamed.ve', 'proveedor@citamed.ve', 'admin@citamed.ve')
  AND (lower(u.email) LIKE '%@test%' OR lower(u.email) LIKE '%@example%' OR lower(u.email) LIKE '%@mock%'
       OR lower(u.email) LIKE '%@citamed.ve%' OR lower(u.email) LIKE '%fake%' OR lower(u.email) LIKE '%demo%'
       OR lower(u.email) LIKE '%prueba%' OR lower(u.email) LIKE '%localhost%');
`;

async function migrate() {
  try {
    await db.sequelize.authenticate();
    await db.sequelize.query(SQL);
    console.log('Directorio: cuentas de prueba excluidas y trigger actualizado.');
  } catch (err) {
    console.error('Falló la migración:', err);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

migrate();
