/**
 * SubscriptionPayment Model - CitaMed
 * Pago de suscripción que reporta el médico y revisa el admin. Máximo uno pendiente por médico.
 */
const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const SubscriptionPayment = sequelize.define('SubscriptionPayment', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false, field: 'user_id' },
    planId: { type: DataTypes.STRING(40), allowNull: false, field: 'plan_id' },
    billingCycle: { type: DataTypes.STRING(10), allowNull: false, field: 'billing_cycle' },
    method: { type: DataTypes.STRING(20), allowNull: false },
    reference: { type: DataTypes.STRING(80), allowNull: false },
    paidAt: { type: DataTypes.DATEONLY, allowNull: false, field: 'paid_at' },
    expectedAmountUsd: { type: DataTypes.DECIMAL(10, 2), allowNull: false, field: 'expected_amount_usd' },
    reportedAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, field: 'reported_amount' },
    reportedCurrency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'USD', field: 'reported_currency' },
    exchangeRate: { type: DataTypes.DECIMAL(14, 4), allowNull: true, field: 'exchange_rate' },
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'pending' },
    reviewedBy: { type: DataTypes.INTEGER, allowNull: true, field: 'reviewed_by' },
    reviewedAt: { type: DataTypes.DATE, allowNull: true, field: 'reviewed_at' },
    rejectReason: { type: DataTypes.STRING(300), allowNull: true, field: 'reject_reason' },
    periodStart: { type: DataTypes.DATE, allowNull: true, field: 'period_start' },
    periodEnd: { type: DataTypes.DATE, allowNull: true, field: 'period_end' },
    // Recibo: se llenan al aprobar
    receiptNumber: { type: DataTypes.STRING(30), allowNull: true, unique: true, field: 'receipt_number' },
    verificationCode: { type: DataTypes.STRING(32), allowNull: true, unique: true, field: 'verification_code' },
    payerName: { type: DataTypes.STRING(200), allowNull: true, field: 'payer_name' }
  }, {
    tableName: 'subscription_payments',
    underscored: true,
    timestamps: true
  });
  return SubscriptionPayment;
};
