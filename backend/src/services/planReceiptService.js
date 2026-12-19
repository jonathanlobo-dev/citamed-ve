/**
 * planReceiptService.js - CitaMed
 * Recibo del pago de un plan: número correlativo, código verificable con QR, PDF y correo al médico.
 * Es un comprobante de pago, no un documento fiscal.
 */
const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const db = require('../models');
const { FRONTEND_URL, VERIFY_DOMAIN_TEXT, formatCaracasDateOnly, generateQrBuffer } = require('./pdf/pdfLayout');

const PLAN_NAMES = { basico: 'Básico', pro: 'Pro' };
const CYCLES = { monthly: 'Mensual', annual: 'Anual' };
const METHODS = { pago_movil: 'Pago móvil', transferencia: 'Transferencia', zelle: 'Zelle' };
const NAVY = '#0B2D4A';
const TEAL = '#0F766E';

const fail = (statusCode, code, message) => Object.assign(new Error(message), { statusCode, code });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Formato venezolano sin depender del idioma instalado en el servidor: 1.234,56
const num = (n, d = 2) => {
  const [int, dec] = Number(n).toFixed(d).split('.');
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${dec ? `,${dec}` : ''}`;
};
const usd = (n) => `$ ${num(n)}`;
const bs = (n, d) => `Bs. ${num(n, d)}`;
const caracasYear = (date) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Caracas', year: 'numeric' }).format(date);
const planLabel = (p) => PLAN_NAMES[p.planId] || p.planId;
const cycleLabel = (p) => (CYCLES[p.billingCycle] || p.billingCycle).toLowerCase();
const received = (p) => (p.reportedCurrency === 'VES' ? bs(p.reportedAmount) : usd(p.reportedAmount));
const periodText = (p) => `Del ${formatCaracasDateOnly(p.periodStart)} al ${formatCaracasDateOnly(p.periodEnd)}`;
const filenameFor = (p) => `recibo-${p.receiptNumber}.pdf`;

/** Siguiente número PLAN-AAAA-000001. El candado dura hasta el final de la transacción. */
async function nextReceiptNumber(now, transaction) {
  const prefix = `PLAN-${caracasYear(now)}-`;
  await db.sequelize.query('SELECT pg_advisory_xact_lock(7003)', { transaction });
  const [rows] = await db.sequelize.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_number FROM '[0-9]+$') AS INTEGER)), 0) AS n
     FROM subscription_payments WHERE receipt_number LIKE :prefix`,
    { replacements: { prefix: `${prefix}%` }, transaction }
  );
  return `${prefix}${String(Number(rows[0]?.n || 0) + 1).padStart(6, '0')}`;
}

/** Campos del recibo que se guardan al aprobar. El nombre queda fijo aunque el médico lo cambie después. */
async function issueFields(userId, now, transaction) {
  const user = await db.User.findByPk(userId, { attributes: ['firstName', 'lastName'], transaction });
  return {
    receiptNumber: await nextReceiptNumber(now, transaction),
    verificationCode: crypto.randomBytes(8).toString('hex').toUpperCase(),
    payerName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim().slice(0, 200) || null
  };
}

function drawLogo(doc, x, y, size) {
  doc.save().translate(x, y).scale(size / 411);
  doc.roundedRect(0, 0, 411, 411, 89).fill(NAVY);
  doc.translate(0, 2);
  doc.path('M 280 67 C 294 67 302 78 302 93 C 302 109 292 120 279 120 L 195 120 C 150 120 118 155 118 204 C 118 251 153 286 195 286 L 279 286 C 293 286 302 298 302 313 C 302 328 293 340 279 340 L 195 340 C 118 340 63 282 63 204 C 63 126 116 67 195 67 Z').fill('#FFFFFF');
  doc.path('M 295 143 C 305 143 312 151 312 160 L 312 181 L 334 181 C 344 181 351 188 351 199 C 351 209 344 216 334 216 L 312 216 L 312 238 C 312 249 305 255 295 255 C 285 255 278 249 278 238 L 278 216 L 256 216 C 246 216 239 209 239 199 C 239 189 246 181 256 181 L 278 181 L 278 160 C 278 150 285 143 295 143 Z').fill('#00BFA6');
  doc.restore();
}

async function generatePlanReceiptPdf(p, { email = '' } = {}) {
  const qr = await generateQrBuffer(`${FRONTEND_URL}/verificar/${p.verificationCode}`);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: { top: 36, bottom: 36, left: 40, right: 40 },
      info: { Title: `Recibo de pago ${p.receiptNumber}`, Author: 'CitaMed', Subject: 'Recibo de pago de plan' }
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Membrete
    drawLogo(doc, 40, 40, 44);
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(20).text('CitaMed', 94, 45);
    doc.fillColor('#64748b').font('Helvetica').fontSize(9).text('citamedve.app  |  soporte@citamedve.app', 94, 69);
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(15).text('Recibo de pago', 332, 45, { width: 240, align: 'right' });
    doc.fillColor(TEAL).fontSize(11).text(p.receiptNumber, 332, 66, { width: 240, align: 'right' });
    doc.rect(40, 98, 532, 3).fill('#00BFA6');

    // Quién pagó y cuándo se emitió
    let y = 120;
    const pair = (label, value, x, width) => {
      doc.fillColor('#64748b').font('Helvetica').fontSize(9).text(label, x, y, { width });
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(11).text(value, x, y + 13, { width, height: 13, ellipsis: true });
    };
    pair('Recibimos de', p.payerName || 'Médico de CitaMed', 40, 320);
    pair('Fecha de emisión', formatCaracasDateOnly(p.reviewedAt), 380, 192);
    if (email) doc.fillColor('#475569').font('Helvetica').fontSize(9).text(email, 40, y + 29, { width: 320, height: 12, ellipsis: true });

    // Detalle
    y = 178;
    const rows = [
      ['Concepto', `Plan ${planLabel(p)} de CitaMed (${cycleLabel(p)})`],
      ['Período que cubre', periodText(p)],
      ['Forma de pago', METHODS[p.method] || p.method],
      ['Referencia', p.reference],
      ['Fecha del pago', formatCaracasDateOnly(p.paidAt)],
      ['Precio del plan', usd(p.expectedAmountUsd)]
    ];
    if (p.reportedCurrency === 'VES' && p.exchangeRate) rows.push(['Tasa BCV', `${bs(p.exchangeRate, 4)} por dólar`]);
    rows.forEach(([label, value], i) => {
      if (i % 2 === 0) doc.rect(40, y, 532, 26).fill('#F2F6F8');
      doc.fillColor('#64748b').font('Helvetica').fontSize(10).text(label, 52, y + 8, { width: 150 });
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10).text(value, 210, y + 8, { width: 350, height: 12, ellipsis: true });
      y += 26;
    });

    // Monto recibido
    y += 10;
    doc.roundedRect(40, y, 532, 52, 8).fill(NAVY);
    doc.fillColor('#FFFFFF').font('Helvetica').fontSize(11).text('Monto recibido', 56, y + 20);
    doc.font('Helvetica-Bold').fontSize(20).text(received(p), 240, y + 16, { width: 316, align: 'right' });
    y += 72;

    // Verificación
    doc.image(qr, 40, y, { width: 80, height: 80 });
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10).text('Comprueba que este recibo es real', 134, y + 10);
    doc.fillColor('#475569').font('Helvetica').fontSize(9).text(`Escanea el QR o escribe este código en ${VERIFY_DOMAIN_TEXT}`, 134, y + 25, { width: 430 });
    doc.fillColor(TEAL).font('Helvetica-Bold').fontSize(12).text(p.verificationCode, 134, y + 42);

    doc.fillColor('#64748b').font('Helvetica').fontSize(8.5)
      .text('Este recibo confirma que CitaMed recibió tu pago. No es un documento fiscal.', 40, 725, { width: 532, align: 'center' });
    doc.end();
  });
}

function buildReceiptEmail(p, { appUrl = FRONTEND_URL } = {}) {
  const rows = [
    ['Recibo', p.receiptNumber],
    ['Plan', `${planLabel(p)} (${cycleLabel(p)})`],
    ['Período', periodText(p)],
    ['Monto recibido', received(p)],
    ['Referencia', p.reference]
  ];
  const link = `${String(appUrl).replace(/\/+$/, '')}/medico/plan`;
  return {
    subject: `Recibo de pago ${p.receiptNumber} de CitaMed`,
    html: `<div style="font-family:Calibri,Arial,sans-serif;max-width:560px;color:#0f172a">
  <h2 style="margin:0 0 12px;color:#0B2D4A">Recibimos tu pago</h2>
  <p>Hola${p.payerName ? `, ${esc(p.payerName)}` : ''}. Tu pago está confirmado. Te dejamos el recibo adjunto en PDF.</p>
  <table style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#6B7280">${esc(k)}</td><td style="padding:3px 0"><strong>${esc(v)}</strong></td></tr>`).join('')}</table>
  <p style="margin:18px 0"><a href="${esc(link)}" style="display:inline-block;background:#0F766E;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Ver mi plan</a></p>
  <p style="color:#64748b;font-size:13px">Este recibo no es un documento fiscal. ¿Dudas? Escribe a soporte@citamedve.app.</p>
</div>`
  };
}

async function findIssued(paymentId, where = {}) {
  const payment = await db.SubscriptionPayment.findOne({ where: { id: paymentId, ...where } });
  if (!payment) throw fail(404, 'NOT_FOUND', 'Pago no encontrado');
  if (payment.status !== 'approved' || !payment.receiptNumber) throw fail(409, 'NO_RECEIPT', 'Este pago todavía no tiene recibo.');
  return payment;
}

/** PDF listo para descargar. ownerId limita la búsqueda a los pagos de ese médico. */
async function getReceiptPdf(paymentId, { ownerId = null } = {}) {
  const payment = await findIssued(paymentId, ownerId ? { userId: ownerId } : {});
  const user = await db.User.findByPk(payment.userId, { attributes: ['email'] });
  return { filename: filenameFor(payment), pdf: await generatePlanReceiptPdf(payment, { email: user?.email || '' }) };
}

/** Manda el recibo al correo del médico. Un fallo del correo no lanza: devuelve si salió o no. */
async function sendReceiptEmail(paymentId, { send } = {}) {
  const payment = await findIssued(paymentId);
  const user = await db.User.findByPk(payment.userId, { attributes: ['email'] });
  if (!user?.email) return { sent: false };
  try {
    const content = await generatePlanReceiptPdf(payment, { email: user.email });
    const sender = send || ((msg) => require('./emailService').sendTransactional(msg));
    const result = await sender({ to: user.email, ...buildReceiptEmail(payment), attachments: [{ filename: filenameFor(payment), content }] });
    return { sent: !!result?.success };
  } catch (error) {
    console.error('[planReceipt] No se pudo enviar el recibo:', error.message);
    return { sent: false };
  }
}

/** Datos públicos del recibo para la página de verificación: iniciales, nunca el nombre ni la referencia. */
async function verifyByCode(code) {
  const p = await db.SubscriptionPayment.findOne({ where: { verificationCode: code, status: 'approved' } });
  if (!p) return null;
  const initials = String(p.payerName || '').split(/\s+/).filter(Boolean).slice(0, 3).map((w) => `${w[0].toUpperCase()}.`).join(' ');
  return {
    valid: true,
    status: 'active',
    type: 'plan_receipt',
    title: `Recibo de pago ${p.receiptNumber}`,
    date: p.reviewedAt,
    payerInitials: initials || null,
    summary: {
      receiptNumber: p.receiptNumber,
      planName: planLabel(p),
      billingCycle: cycleLabel(p),
      periodStart: p.periodStart,
      periodEnd: p.periodEnd,
      amount: Number(p.reportedAmount),
      currency: p.reportedCurrency
    }
  };
}

module.exports = { issueFields, generatePlanReceiptPdf, buildReceiptEmail, getReceiptPdf, sendReceiptEmail, verifyByCode, num };
