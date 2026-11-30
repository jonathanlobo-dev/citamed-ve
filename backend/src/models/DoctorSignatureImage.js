/**
 * DoctorSignatureImage.js - CITAMED.VE
 * Firma, sello y logo del médico (opcionales). Cada imagen es inmutable: al cambiarla se guarda una fila
 * nueva y la anterior queda inactiva, porque los documentos ya emitidos la siguen usando.
 * Vive en la base (no en el disco ni en un enlace público) y entra en el respaldo diario.
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('DoctorSignatureImage', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  doctorId: { type: DataTypes.INTEGER, allowNull: false, field: 'doctor_id', references: { model: 'users', key: 'id' } },
  kind: { type: DataTypes.STRING(10), allowNull: false, validate: { isIn: [['signature', 'seal', 'logo']] } },
  image: { type: DataTypes.BLOB, allowNull: false },
  active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
}, {
  tableName: 'doctor_signature_images',
  underscored: true,
  timestamps: true
});
