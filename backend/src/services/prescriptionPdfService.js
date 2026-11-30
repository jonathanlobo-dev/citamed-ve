/**
 * Prescription PDF Service - CITAMED.VE
 * Récipe médico en PDF: Carta horizontal, talón de récipe y talón de indicaciones, con QR verificable
 */

const PDFDocument = require('pdfkit');
const {
  FRONTEND_URL,
  formatCaracasDate,
  doctorTitle,
  extractDoctorData,
  extractPatientData,
  generateQrBuffer
} = require('./pdf/pdfLayout');
const { drawRecipe } = require('./pdf/recipeLayout');

/**
 * Genera el Buffer del PDF del récipe médico
 * @param {Object} prescription - Objeto Prescription con includes (doctor, patient, appointment)
 * @param {{signature?: Buffer, seal?: Buffer}} images - firma y sello con los que se emitió
 * @returns {Promise<Buffer>}
 */
async function generatePrescriptionPdf(prescription, images = {}) {
  // Récipes nuevos: encabezado guardado al emitir. Los anteriores se arman con el perfil actual
  const doctorData = prescription.issuedHeader || extractDoctorData(prescription.doctor, prescription.appointment);
  const patientData = extractPatientData(prescription.patient, prescription.createdAt);
  const qrBuffer = await generateQrBuffer(`${FRONTEND_URL}/verificar-recipe/${prescription.verificationCode}`);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      layout: 'landscape',
      margin: 0, // todo se coloca por posición; sin márgenes pdfkit no agrega hojas por su cuenta
      info: {
        Title: `Récipe Médico - ${prescription.verificationCode}`,
        Author: doctorData.doctorFullName,
        Subject: 'Récipe Médico Electrónico CitaMed'
      }
    });

    const buffers = [];
    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    drawRecipe(doc, prescription, {
      doctorData,
      patientData,
      qrBuffer,
      images,
      verificationCode: prescription.verificationCode,
      isVoided: prescription.status === 'voided'
    });

    doc.end();
  });
}

module.exports = {
  generatePrescriptionPdf,
  doctorTitle,
  formatCaracasDate
};
