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
const { generatePaymentReceiptPdf } = require('./paymentReceiptPdfService');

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

/** Recibos de consulta y de planes: también abren desde su QR. null si el código no es de un recibo */
async function receiptPdf(code) {
  const payment = await db.Payment.findOne({
    where: { verificationCode: code, status: ['approved', 'voided'] },
    attributes: ['id', 'doctorId']
  });
  if (payment) {
    const full = await require('./paymentService').getPaymentForUser(payment.id, { id: payment.doctorId });
    return generatePaymentReceiptPdf(full, { logo: await doctorSignatureService.currentLogo(payment.doctorId) });
  }
  const plan = await db.SubscriptionPayment.findOne({ where: { verificationCode: code, status: 'approved' }, attributes: ['id'] });
  return plan ? (await require('./planReceiptService').getReceiptPdf(plan.id)).pdf : null;
}

async function getSharedPdf(rawCode, key) {
  const code = normalize(rawCode);
  const check = checkShareKey(code, key);
  if (check === 'expired') throw fail(410, 'Este enlace venció. Pide que te lo envíen de nuevo.');
  if (check !== 'ok') throw fail(403, 'Este enlace no es válido.');
  const found = await findByCode(code);
  if (!found) {
    const receipt = await receiptPdf(code);
    if (receipt) return receipt;
    throw fail(404, 'Documento no encontrado');
  }
  const images = await doctorSignatureService.imagesFor(found.row);
  return found.type === 'prescription'
    ? generatePrescriptionPdf(await prescriptionService.getPrescriptionWithDetails(found.row.id), images)
    : generateMedicalDocumentPdf(await medicalDocumentService.getMedicalDocumentWithDetails(found.row.id), images);
}

const httpsOnly = (url) => (/^https:\/\//.test(url || '') ? url : null);

/**
 * Marca del consultorio para el visor y la vista previa del enlace; nada del paciente.
 * logoPath (logo del médico) es relativo a /api; clinicLogoUrl y doctorPhoto son enlaces completos.
 */
async function getBrand(rawCode) {
  const code = normalize(rawCode);
  const found = await findByCode(code);
  const owner = found
    ? found.row
    : await db.Payment.findOne({ where: { verificationCode: code }, attributes: ['id', 'doctorId', 'appointmentId'] });
  if (!owner) return { clinicName: null, logoPath: null, clinicLogoUrl: null, doctorPhoto: null };
  const header = owner.issuedHeader || owner.content?.issuedHeader || null;
  const [logoId, profile, appointment] = await Promise.all([
    doctorSignatureService.logoIdFor(owner.doctorId, header),
    db.DoctorProfile.findOne({ where: { userId: owner.doctorId }, attributes: ['id', 'clinicName', 'profilePhoto'] }),
    owner.appointmentId
      ? db.Appointment.findByPk(owner.appointmentId, {
        attributes: ['id'],
        include: [{ model: db.Clinic, as: 'clinic', attributes: ['id', 'commercialName', 'logoUrl'] }]
      })
      : null
  ]);
  const clinic = appointment?.clinic;
  return {
    clinicName: header?.clinicDisplay || clinic?.commercialName || profile?.clinicName || null,
    logoPath: logoId ? `/public/logos/${logoId}` : null,
    clinicLogoUrl: httpsOnly(clinic?.logoUrl),
    doctorPhoto: httpsOnly(profile?.profilePhoto)
  };
}

module.exports = { getSharedPdf, getBrand };
