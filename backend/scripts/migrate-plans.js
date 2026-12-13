/**
 * migrate-plans.js - CitaMed
 * Tabla `plans` (planes de suscripción del médico) con RLS, y los planes iniciales Básico y Pro.
 * Solo datos: todavía no se cobra ni se bloquea nada por plan. Es idempotente: no pisa lo ya editado.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const db = require('../src/models');

const INITIAL_PLANS = [
  {
    id: 'basico',
    name: 'Básico',
    description: 'Todo lo esencial para atender y organizar tu consultorio.',
    priceMonthlyUsd: 20,
    annualMonths: 10,
    isPopular: false,
    sortOrder: 1,
    features: [
      'Perfil en el directorio de CitaMed',
      'Agenda y citas en línea',
      'Sala de espera en tiempo real',
      'Historia clínica y Espacio Clínico',
      'Récipes e informes PDF con código QR',
      'Recordatorios y avisos al paciente',
      'Cobros a tasa BCV'
    ]
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'Para consultorios con apoyo de asistente y herramientas avanzadas.',
    priceMonthlyUsd: 45,
    annualMonths: 10,
    isPopular: true,
    sortOrder: 2,
    features: [
      'Todo lo del plan Básico',
      'Asistente o secretaria con su propia cuenta',
      'Asistente con inteligencia artificial',
      'Página pública con estilo personalizado',
      'Reportes del consultorio',
      'Soporte prioritario'
    ]
  }
];

async function migrate() {
  try {
    await db.sequelize.authenticate();
    await db.sequelize.query(`
      CREATE TABLE IF NOT EXISTS plans (
        id VARCHAR(40) PRIMARY KEY,
        name VARCHAR(80) NOT NULL,
        description TEXT,
        price_monthly_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
        annual_months INTEGER NOT NULL DEFAULT 10,
        features JSONB NOT NULL DEFAULT '[]'::jsonb,
        is_popular BOOLEAN NOT NULL DEFAULT FALSE,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
    `);

    for (const p of INITIAL_PLANS) {
      await db.sequelize.query(
        `INSERT INTO plans (id, name, description, price_monthly_usd, annual_months, features, is_popular, active, sort_order)
         VALUES (:id, :name, :description, :priceMonthlyUsd, :annualMonths, CAST(:features AS jsonb), :isPopular, TRUE, :sortOrder)
         ON CONFLICT (id) DO NOTHING`,
        { replacements: { ...p, features: JSON.stringify(p.features) } }
      );
    }
    console.log('Tabla plans lista (con RLS) y planes iniciales insertados si faltaban.');
  } catch (err) {
    console.error('La migración falló:', err.message);
    process.exit(1);
  } finally {
    await db.sequelize.close();
  }
}

if (require.main === module) migrate();
module.exports = migrate;
