/**
 * Plan Model - CitaMed
 * Planes de suscripción del médico. Por ahora solo son datos editables desde el superadmin:
 * no se cobra ni se bloquea nada según el plan.
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Plan = sequelize.define('Plan', {
    id: {
      type: DataTypes.STRING(40),
      primaryKey: true,
      allowNull: false
    },
    name: {
      type: DataTypes.STRING(80),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    priceMonthlyUsd: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      field: 'price_monthly_usd'
    },
    // El año se paga como N meses (por defecto 10)
    annualMonths: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 10,
      field: 'annual_months'
    },
    features: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: []
    },
    // Límites del plan: aiActionsPerMonth, maxAssistants, hasReports, hasPublicTheme
    limits: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: []
    },
    isPopular: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_popular'
    },
    active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'sort_order'
    }
  }, {
    tableName: 'plans',
    underscored: true,
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  });

  return Plan;
};
