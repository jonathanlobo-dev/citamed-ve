/**
 * pdfLayout.js - CITAMED.VE
 * M03 / Semana 6 - Componentes y diseño común para PDFs clínicos (Récipes y Documentos Médicos)
 */

const QRCode = require('qrcode');
const { createQrKey } = require('../../utils/shareKey');

const FRONTEND_URL = process.env.FRONTEND_URL || 'https://app.citamedve.app';
// Texto impreso bajo el QR: el dominio actual y la página donde se escribe el código (antes decía
// citamed-ve.pages.dev/verificar, un dominio viejo y sin página: daba "no existe", QA 23/11)
const VERIFY_DOMAIN_TEXT = `${FRONTEND_URL.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/verificar`;

/**
 * Formatea fecha en zona horaria de Caracas
 */
function formatCaracasDate(date) {
  try {
    return new Intl.DateTimeFormat('es-VE', {
      timeZone: 'America/Caracas',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date(date));
  } catch {
    return new Date(date).toLocaleString();
  }
}

/**
 * Formatea solo fecha (sin hora) en zona horaria de Caracas
 */
function formatCaracasDateOnly(date) {
  // 'YYYY-MM-DD' ya es una fecha local: pasarla por Date la toma como medianoche UTC
  // y en Caracas la mostraría como el día anterior
  const dateOnly = typeof date === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  try {
    return new Intl.DateTimeFormat('es-VE', {
      timeZone: 'America/Caracas',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(new Date(date));
  } catch {
    return String(date).split('T')[0];
  }
}

const { doctorTitle } = require('../../utils/doctorTitle');

/**
 * Calcula la edad a partir de la fecha de nacimiento
 */
function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age > 0 ? `${age} años` : 'Menor de 1 año';
}

/**
 * Extrae y formatea datos del médico y consultorio
 */
function extractDoctorData(doctor = {}, appointment = {}) {
  const doctorProfile = doctor.doctorProfile || {};
  const specialtyName = doctorProfile.specialty?.name || appointment.specialty?.name || 'Medicina General';
  const doctorFullName = `${doctorTitle(doctor.gender)} ${doctorProfile.firstName || doctor.firstName || ''} ${doctorProfile.lastName || doctor.lastName || ''}`.trim();
  const mpps = doctorProfile.mppsNumber || doctorProfile.mpps_number || 'N/A';
  const license = doctorProfile.licenseNumber || 'N/A';

  const clinic = appointment.clinic || {};
  const clinicLocation = appointment.clinicLocation || {};
  const clinicDisplay = clinic.commercialName || doctorProfile.clinicName || 'Consultorio Médico';
  const addressDisplay = clinicLocation.address || doctorProfile.clinicAddress || '';
  // Solo el número público del consultorio; nunca el teléfono personal del médico
  const phoneDisplay = doctorProfile.whatsappNumber || '';

  return {
    doctorFullName,
    specialtyName,
    mpps,
    license,
    clinicDisplay,
    addressDisplay,
    phoneDisplay
  };
}

/**
 * Extrae y formatea datos del paciente
 */
function extractPatientData(patient = {}, createdAt = new Date()) {
  const patientProfile = patient.patientProfile || {};
  const patientFullName = `${patientProfile.firstName || patient.firstName || ''} ${patientProfile.lastName || patient.lastName || ''}`.trim();
  const idDoc = patientProfile.identificationNumber
    ? `${patientProfile.identificationType || 'CI'}: ${patientProfile.identificationNumber}`
    : 'No registrada';
  const ageDisplay = calculateAge(patientProfile.dateOfBirth) || 'No especificada';
  const issueDateStr = formatCaracasDate(createdAt);

  return {
    patientFullName,
    idDoc,
    ageDisplay,
    issueDateStr,
    identificationNumber: patientProfile.identificationNumber || '',
    identificationType: patientProfile.identificationType || 'V'
  };
}

/**
 * Enlace del QR impreso: abre el documento completo. La llave va después de # para no quedar en registros
 */
function verifyUrlFor(code) {
  const key = createQrKey(code);
  return `${FRONTEND_URL.replace(/\/+$/, '')}/verificar/${code}${key ? `#k=${key}` : ''}`;
}

/**
 * Genera buffer de código QR para verificación
 */
async function generateQrBuffer(url) {
  return await QRCode.toBuffer(url, {
    width: 400, // nítido al imprimir; el tamaño en la hoja lo pone cada PDF
    margin: 1,
    color: {
      dark: '#1e293b',
      light: '#ffffff'
    }
  });
}

/**
 * Dibuja la marca de agua ANULADO
 */
function drawVoidWatermark(doc) {
  doc.save();
  doc.rotate(-35, { origin: [306, 396] });
  doc.fontSize(70);
  doc.fillColor('#ef4444', 0.25);
  doc.text('ANULADO', 120, 360, { align: 'center', width: 400 });
  doc.restore();
}

/**
 * Dibuja el encabezado y membrete del médico
 */
function drawHeader(doc, doctorData, logo) {
  // El logo va arriba a la derecha; el texto del membrete le deja su espacio
  const width = logo ? 412 : 532;
  if (logo) doc.image(logo, 462, 46, { fit: [110, 56], align: 'right', valign: 'center' });

  // Encabezado decorativo CitaMed (Barra Teal)
  doc.rect(40, 36, 532, 4).fill('#0d9488');

  // Membrete del Médico
  doc.moveDown(0.8);
  doc.fillColor('#0f172a').fontSize(16).font('Helvetica-Bold').text(doctorData.doctorFullName, 40, 48, { width });
  doc.fillColor('#0d9488').fontSize(11).font('Helvetica-Bold').text(doctorData.specialtyName, { width });

  doc.moveDown(0.2);
  doc.fillColor('#475569').fontSize(9).font('Helvetica')
    .text(`MPPS: ${doctorData.mpps}   |   Colegio de Médicos / Matrícula: ${doctorData.license}`, { width });

  if (doctorData.clinicDisplay || doctorData.addressDisplay || doctorData.phoneDisplay) {
    const locationText = [doctorData.clinicDisplay, doctorData.addressDisplay, doctorData.phoneDisplay ? `Telf: ${doctorData.phoneDisplay}` : '']
      .filter(Boolean)
      .join(' - ');
    doc.fillColor('#64748b').fontSize(8.5).font('Helvetica').text(locationText, { width });
  }

  // Línea separadora
  doc.moveDown(0.6);
  const line1Y = logo ? Math.max(doc.y, 108) : doc.y;
  doc.strokeColor('#cbd5e1').lineWidth(1).moveTo(40, line1Y).lineTo(572, line1Y).stroke();
  doc.y = line1Y + 8;
}

/**
 * Dibuja la caja de datos del paciente
 */
function drawPatientBox(doc, patientData) {
  doc.moveDown(0.6);
  const patientY = doc.y;

  // Caja gris suave para datos del paciente
  doc.rect(40, patientY, 532, 42).fillAndStroke('#f8fafc', '#e2e8f0');

  doc.fillColor('#334155').fontSize(9).font('Helvetica-Bold')
    .text('Paciente:', 50, patientY + 8)
    .font('Helvetica').text(patientData.patientFullName, 100, patientY + 8)
    .font('Helvetica-Bold').text('Cédula:', 330, patientY + 8)
    .font('Helvetica').text(patientData.idDoc, 380, patientY + 8);

  doc.font('Helvetica-Bold')
    .text('Fecha:', 50, patientY + 24)
    .font('Helvetica').text(patientData.issueDateStr, 100, patientY + 24)
    .font('Helvetica-Bold').text('Edad:', 330, patientY + 24)
    .font('Helvetica').text(patientData.ageDisplay, 380, patientY + 24);

  doc.y = patientY + 50;
  doc.x = 40;
}

/**
 * Línea de firma con el nombre y el MPPS debajo. Si el médico subió firma o sello, van sobre la línea
 * sin deformarse; con los dos, uno al lado del otro.
 */
function drawSignatureBlock(doc, { x, width, lineY, doctorFullName, mpps, signature, seal }) {
  const images = [signature, seal].filter(Boolean);
  const slot = width / (images.length || 1);
  images.forEach((image, i) => {
    doc.image(image, x + i * slot + 3, lineY - 50, { fit: [slot - 6, 48], align: 'center', valign: 'bottom' });
  });
  doc.strokeColor('#64748b').lineWidth(1).moveTo(x, lineY).lineTo(x + width, lineY).stroke();
  // Un nombre largo se achica para que se lea completo
  doc.fillColor('#0f172a').font('Helvetica-Bold');
  let nameSize = 8.5;
  while (nameSize > 5.5 && doc.fontSize(nameSize).widthOfString(doctorFullName) > width - 2) nameSize -= 0.5;
  doc.fontSize(nameSize)
    .text(doctorFullName, x, lineY + 5, { width, height: 11, align: 'center', ellipsis: true });
  if (mpps && mpps !== 'N/A') {
    doc.fillColor('#475569').fontSize(7.5).font('Helvetica')
      .text(`MPPS: ${mpps}`, x, lineY + 16, { width, height: 10, align: 'center', ellipsis: true });
  }
}

/**
 * Dibuja el pie de página fijo con firma, QR y leyenda de CitaMed
 */
function drawFooter(doc, { doctorFullName, mpps, verificationCode, qrBuffer, signature, seal, verifyDomainText = VERIFY_DOMAIN_TEXT }) {
  const footerTop = 640;
  if (doc.y > footerTop - 10) {
    doc.addPage();
  }

  // Línea separadora pie
  doc.strokeColor('#e2e8f0').lineWidth(0.8).moveTo(40, footerTop).lineTo(572, footerTop).stroke();

  // Firma del Médico (lado izquierdo): espacio para la firma y el sello, digitales o a mano
  drawSignatureBlock(doc, { x: 50, width: 200, lineY: footerTop + 58, doctorFullName, mpps, signature, seal });

  // Código QR y verificación (lado derecho)
  doc.image(qrBuffer, 320, footerTop + 10, { width: 68, height: 68 });

  const qrTextX = 398;
  const qrTextY = footerTop + 14;
  doc.fillColor('#0f172a').fontSize(8.5).font('Helvetica-Bold').text('Verificación de autenticidad', qrTextX, qrTextY);
  doc.fillColor('#475569').fontSize(7.5).font('Helvetica')
    .text('Escanee el código QR o verifique con el código:', qrTextX, qrTextY + 12, { width: 174 });
  doc.fillColor('#0d9488').fontSize(9).font('Helvetica-Bold')
    .text(verificationCode, qrTextX, qrTextY + 26);
  doc.fillColor('#64748b').fontSize(7).font('Helvetica')
    .text(verifyDomainText, qrTextX, qrTextY + 40);

  // Marca de agua / footer CitaMed
  doc.fillColor('#94a3b8').fontSize(7.5).font('Helvetica')
    .text('CitaMed · Plataforma de Salud Digital de Venezuela · Documento médico emitido electrónicamente', 40, 746, { align: 'center', width: 532 });
}

module.exports = {
  FRONTEND_URL,
  formatCaracasDate,
  formatCaracasDateOnly,
  doctorTitle,
  calculateAge,
  extractDoctorData,
  extractPatientData,
  verifyUrlFor,
  generateQrBuffer,
  drawVoidWatermark,
  drawHeader,
  drawPatientBox,
  drawSignatureBlock,
  drawFooter,
  VERIFY_DOMAIN_TEXT
};
