/**
 * Prescription Model - CITAMED.VE
 * M03 / Semana 5 - Récipe Médico en PDF con QR verificable
 */

const { DataTypes } = require('sequelize');
const { createShareKey } = require('../utils/shareKey');

module.exports = (sequelize) => {
  const Prescription = sequelize.define('Prescription', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    appointmentId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'appointment_id',
      references: {
        model: 'appointments',
        key: 'id'
      },
      onDelete: 'RESTRICT'
    },
    doctorId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'doctor_id',
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'RESTRICT'
    },
    patientId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'patient_id',
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'RESTRICT'
    },
    items: {
      type: DataTypes.JSONB,
      allowNull: false,
      comment: 'Array de medicamentos [{ medication, presentation, dose, frequency, duration, instructions }]'
    },
    indications: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Indicaciones generales del récipe'
    },
    patientInstructions: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'patient_instructions',
      comment: 'Indicaciones claras y cálidas para el paciente generadas con IA y aprobadas por el médico'
    },
    verificationCode: {
      type: DataTypes.STRING(32),
      allowNull: false,
      unique: true,
      field: 'verification_code',
      comment: 'Código aleatorio único de verificación pública'
    },
    shareKey: {
      type: DataTypes.VIRTUAL,
      get() { return createShareKey(this.getDataValue('verificationCode')); },
      comment: 'Llave para compartir el PDF completo; solo llega a quien ya puede ver el documento'
    },
    signatureImageId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'signature_image_id',
      comment: 'Firma con la que se emitió (doctor_signature_images)'
    },
    sealImageId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'seal_image_id',
      comment: 'Sello con el que se emitió (doctor_signature_images)'
    },
    issuedHeader: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'issued_header',
      comment: 'Encabezado del médico y consultorio tal como estaba al emitir'
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'active',
      validate: {
        isIn: [['active', 'voided']]
      },
      comment: 'active | voided'
    }
  }, {
    tableName: 'prescriptions',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['appointment_id'] },
      { fields: ['doctor_id'] },
      { fields: ['patient_id'] }
    ]
  });

  return Prescription;
};
