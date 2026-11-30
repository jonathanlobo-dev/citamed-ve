/**
 * sharedDocumentService.js - CITAMED.VE
 * Enlaces públicos de documentos: PDF completo con llave y marca (logo y consultorio) para la vista previa.
 */

const db = require('../models');
const { checkShareKey } = require('../utils/shareKey');
const prescriptionService = require('./prescriptionService');
const medicalDocumentService = require('./medicalDocumentService');
const doctorSignatureService = require('./doctorSignatureService');
const { generatePrescriptionPdf } = require('./prescriptionPdfService');
const { generateMedicalDocumentPdf } = require('./medicalDocumentPdfService');

const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const normalize = (code) => String(code || '').trim().toUpperCase();

async function findByCode(code) {
  const where = { verificationCode: code };
  const prescription = await db.Prescription.findOne({ where });
  if (prescription) return { type: 'prescription', row: prescription };
  const doc = await db.MedicalDocument.findOne({ where });
  if (!doc || doc.type === 'attachment' || doc.status === 'deleted') return null;
  return { type: doc.type, row: doc };
}

async function getSharedPdf(rawCode, key) {
  const code = normalize(rawCode);
  const check = checkShareKey(code, key);
  if (check === 'expired') throw fail(410, 'Este enlace venció. Pide que te lo envíen de nuevo.');
  if (check !== 'ok') throw fail(403, 'Este enlace no es válido.');
  const found = await findByCode(code);
  if (!found) throw fail(404, 'Documento no encontrado');
  const images = await doctorSignatureService.imagesFor(found.row);
  return found.type === 'prescription'
    ? generatePrescriptionPdf(await prescriptionService.getPrescriptionWithDetails(found.row.id), images)
    : generateMedicalDocumentPdf(await medicalDocumentService.getMedicalDocumentWithDetails(found.row.id), images);
}

/** Logo y consultorio con que se emitió; nada del paciente. logoPath es relativo a /api */
async function getBrand(rawCode) {
  const code = normalize(rawCode);
  const found = await findByCode(code);
  const owner = found
    ? found.row
    : await db.Payment.findOne({ where: { verificationCode: code }, attributes: ['id', 'doctorId'] });
  if (!owner) return { clinicName: null, logoPath: null };
  const header = owner.issuedHeader || owner.content?.issuedHeader || null;
  const logoId = await doctorSignatureService.logoIdFor(owner.doctorId, header);
  return { clinicName: header?.clinicDisplay || null, logoPath: logoId ? `/public/logos/${logoId}` : null };
}

module.exports = { getSharedPdf, getBrand };
