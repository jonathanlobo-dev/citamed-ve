/**
 * DoctorSubscription Model - CitaMed
 * Suscripción del médico: una fila por médico (user_id único). Sin fila = cuenta anterior, acceso completo.
 * El estado (trial, active, in_review, expired) se calcula con utils/subscriptionState.js.
 */
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const DoctorSubscription = sequelize.define('DoctorSubscription', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false, unique: true, field: 'user_id' },
    trialStartedAt: { type: DataTypes.DATE, allowNull: false, field: 'trial_started_at' },
    trialEndsAt: { type: DataTypes.DATE, allowNull: false, field: 'trial_ends_at' },
    planId: { type: DataTypes.STRING(40), allowNull: true, field: 'plan_id' },
    previousPlanId: { type: DataTypes.STRING(40), allowNull: true, field: 'previous_plan_id' },
    billingCycle: { type: DataTypes.STRING(10), allowNull: true, field: 'billing_cycle' },
    currentPeriodStart: { type: DataTypes.DATE, allowNull: true, field: 'current_period_start' },
    currentPeriodEnd: { type: DataTypes.DATE, allowNull: true, field: 'current_period_end' },
    graceStartedAt: { type: DataTypes.DATE, allowNull: true, field: 'grace_started_at' },
    graceForEnd: { type: DataTypes.DATE, allowNull: true, field: 'grace_for_end' },
    lastReminder: { type: DataTypes.STRING(60), allowNull: true, field: 'last_reminder' }
  }, {
    tableName: 'doctor_subscriptions',
    underscored: true,
    timestamps: true
  });
  return DoctorSubscription;
};
