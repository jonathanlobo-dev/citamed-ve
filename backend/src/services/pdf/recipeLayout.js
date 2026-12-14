/**
 * recipeLayout.js - CITAMED.VE
 * Récipe en Carta horizontal con dos talones: RÉCIPE (para la farmacia) a la izquierda e INDICACIONES
 * (para el paciente) a la derecha, con línea de corte. Cada talón lleva membrete, datos del paciente,
 * QR y firma. Lo que no cabe pasa a otra hoja; nunca se recorta texto.
 */

const { VERIFY_DOMAIN_TEXT, drawSignatureBlock } = require('./pdfLayout');

const PAGE = { width: 792, height: 612 };
const COLUMN_WIDTH = 340;
const COLUMNS = { left: 28, right: 424 };
const BODY_TOP = 178;
const BODY_BOTTOM = 474;
const FOOTER_TOP = 482;
const COLORS = { navy: '#0d304b', teal: '#0d9488', dark: '#0f172a', text: '#334155', muted: '#64748b', line: '#cbd5e1' };

/** Parte un texto en líneas que caben en el ancho, midiendo con la letra real */
function wrap(doc, text, width, font, size) {
  doc.font(font).fontSize(size);
  const lines = [];
  for (const paragraph of String(text).split(/\r?\n/)) {
    let line = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length < 400 && doc.widthOfString(candidate) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // Palabra más ancha que la columna: se avanza letra por letra desde el inicio, así un texto
      // larguísimo sin espacios no se mide entero en cada vuelta
      while (word.length > 1) {
        let n = 1;
        while (n < word.length && doc.widthOfString(word.slice(0, n + 1)) <= width) n++;
        if (n === word.length) break;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

/** Una sola línea, con puntos suspensivos si no cabe (solo para membrete y datos del paciente) */
function oneLine(doc, text, x, y, width) {
  doc.text(String(text || ''), x, y, { width, height: doc.currentLineHeight() + 1, ellipsis: true });
}

function textBlock(doc, rows, gapAfter = 7) {
  const lines = [];
  for (const { text, font = 'Helvetica', size = 9, color = COLORS.text, indent = 0 } of rows) {
    if (!text) continue;
    for (const line of wrap(doc, text, COLUMN_WIDTH - 12 - indent, font, size)) {
      lines.push({ line, font, size, color, indent, height: size * 1.28 });
    }
  }
  return { lines, height: lines.reduce((h, l) => h + l.height, 0), gapAfter };
}

/** Reparte los bloques en hojas. Un bloque no se parte si cabe entero en la hoja siguiente. */
function paginate(blocks, available) {
  const pages = [[]];
  let used = 0;
  const newPage = () => { pages.push([]); used = 0; };
  for (const block of blocks) {
    if (used > 0 && used + block.height > available && block.height <= available) newPage();
    for (const line of block.lines) {
      if (used + line.height > available) newPage();
      pages[pages.length - 1].push({ ...line, offset: used });
      used += line.height;
    }
    used += block.gapAfter;
  }
  return pages;
}

function buildBlocks(doc, prescription) {
  const items = Array.isArray(prescription.items) ? prescription.items : [];
  const bold = { font: 'Helvetica-Bold', color: COLORS.dark };

  const recipe = items.map((item, i) => textBlock(doc, [
    { ...bold, size: 10.5, text: `${i + 1}. ${item.medication || ''}` },
    { text: item.presentation, size: 9.5, indent: 14 },
    { text: item.quantity ? `Cantidad: ${item.quantity}` : '', size: 9.5, indent: 14 }
  ], 9));

  const indications = items.map((item, i) => textBlock(doc, [
    { ...bold, size: 9.5, text: `${i + 1}. ${item.medication || ''}` },
    {
      text: [
        item.dose ? `Dosis: ${item.dose}` : '',
        item.frequency ? `Frecuencia: ${item.frequency}` : '',
        item.duration ? `Duración: ${item.duration}` : ''
      ].filter(Boolean).join('  ·  '),
      indent: 14
    },
    { text: item.instructions, indent: 14, color: COLORS.muted }
  ]));

  const section = (title, body) => {
    if (!body || !body.trim()) return;
    indications.push(textBlock(doc, [
      { text: title, font: 'Helvetica-Bold', size: 9.5, color: COLORS.teal },
      { text: body.trim() }
    ]));
  };
  section('Indicaciones generales', prescription.indications);
  section('Indicaciones para el paciente', prescription.patientInstructions);
  return { recipe, indications };
}

function drawLetterhead(doc, x, doctorData, logo) {
  // El logo va arriba a la derecha del talón; el texto le deja su espacio
  const width = logo ? COLUMN_WIDTH - 92 : COLUMN_WIDTH;
  doc.rect(x, 26, COLUMN_WIDTH, 3).fill(COLORS.teal);
  if (logo) doc.image(logo, x + COLUMN_WIDTH - 84, 34, { fit: [84, 66], align: 'right', valign: 'center' });
  doc.fillColor(COLORS.navy).font('Helvetica-Bold');
  // Un nombre largo se achica para que se lea completo
  let nameSize = 13;
  while (nameSize > 8 && doc.fontSize(nameSize).widthOfString(doctorData.doctorFullName) > width - 2) nameSize -= 0.5;
  doc.fontSize(nameSize);
  oneLine(doc, doctorData.doctorFullName, x, 35, width);
  doc.fillColor(COLORS.teal).fontSize(9.5);
  oneLine(doc, doctorData.specialtyName, x, 51, width);
  const credentials = [
    doctorData.mpps && doctorData.mpps !== 'N/A' ? `MPPS: ${doctorData.mpps}` : '',
    doctorData.license && doctorData.license !== 'N/A' ? `Colegio de Médicos: ${doctorData.license}` : ''
  ].filter(Boolean).join('  |  ');
  doc.fillColor(COLORS.text).font('Helvetica').fontSize(8);
  oneLine(doc, credentials, x, 64, width);
  doc.fillColor(COLORS.muted).fontSize(7.5);
  const place = [doctorData.clinicDisplay, doctorData.phoneDisplay ? `Telf: ${doctorData.phoneDisplay}` : ''];
  oneLine(doc, place.filter(Boolean).join('  |  '), x, 75, width);
  if (doctorData.addressDisplay) {
    doc.text(doctorData.addressDisplay, x, 85, { width, height: 19, ellipsis: true });
  }
}

function drawPatient(doc, x, patientData) {
  const y = 108;
  doc.lineWidth(0.8).roundedRect(x, y, COLUMN_WIDTH, 34, 4).fillAndStroke('#f8fafc', COLORS.line);
  const field = (label, value, fx, fy, width) => {
    doc.fillColor(COLORS.muted).font('Helvetica-Bold').fontSize(7.5).text(label, fx, fy + 0.5, { lineBreak: false });
    const offset = doc.widthOfString(label) + 4;
    doc.fillColor(COLORS.dark).font('Helvetica').fontSize(8.5);
    oneLine(doc, value, fx + offset, fy, width - offset);
  };
  field('Paciente:', patientData.patientFullName, x + 8, y + 6, 206);
  field('Cédula:', patientData.idDoc, x + 220, y + 6, 116);
  field('Fecha:', patientData.issueDateStr, x + 8, y + 20, 206);
  field('Edad:', patientData.ageDisplay, x + 220, y + 20, 116);
}

function drawVoided(doc, x) {
  doc.save();
  doc.rotate(-35, { origin: [x + COLUMN_WIDTH / 2, 310] });
  doc.font('Helvetica-Bold').fontSize(58).fillColor('#ef4444', 0.22);
  doc.text('ANULADO', x + (COLUMN_WIDTH - doc.widthOfString('ANULADO')) / 2, 285, { lineBreak: false });
  doc.restore();
  doc.fillOpacity(1);
}

function drawFooter(doc, x, ctx) {
  const tx = x + 68;
  const line = (text, y, size, color, font = 'Helvetica') =>
    doc.fillColor(color).font(font).fontSize(size).text(text, tx, FOOTER_TOP + y, { lineBreak: false });

  doc.strokeColor(COLORS.line).lineWidth(0.8).moveTo(x, FOOTER_TOP).lineTo(x + COLUMN_WIDTH, FOOTER_TOP).stroke();
  doc.image(ctx.qrBuffer, x, FOOTER_TOP + 12, { width: 62, height: 62 });
  line('Verifica este récipe', 18, 7.5, COLORS.dark, 'Helvetica-Bold');
  line('Escanea el QR o escribe el código:', 30, 6.5, COLORS.text);
  line(ctx.verificationCode, 41, 8, COLORS.teal, 'Helvetica-Bold');
  line(VERIFY_DOMAIN_TEXT, 54, 6.5, COLORS.muted);

  drawSignatureBlock(doc, {
    x: x + 190,
    width: 150,
    lineY: FOOTER_TOP + 60,
    doctorFullName: ctx.doctorData.doctorFullName,
    mpps: ctx.doctorData.mpps,
    signature: ctx.images.signature,
    seal: ctx.images.seal
  });

  const pageText = ctx.pageCount > 1 ? ` · Hoja ${ctx.page} de ${ctx.pageCount}` : '';
  doc.fillColor('#94a3b8').font('Helvetica').fontSize(6.5)
    .text(`CitaMed · Documento médico emitido electrónicamente${pageText}`, x, 584, { width: COLUMN_WIDTH, align: 'center' });
}

function drawColumn(doc, x, title, lines, ctx) {
  drawLetterhead(doc, x, ctx.doctorData, ctx.images.logo);
  drawPatient(doc, x, ctx.patientData);

  doc.roundedRect(x, 150, COLUMN_WIDTH, 18, 3).fill(COLORS.navy);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10)
    .text(title, x, 155, { width: COLUMN_WIDTH, align: 'center' });

  for (const l of lines) {
    doc.fillColor(l.color).font(l.font).fontSize(l.size)
      .text(l.line, x + 6 + l.indent, BODY_TOP + l.offset, { lineBreak: false });
  }
  drawFooter(doc, x, ctx);
  // DEF-32: la marca va encima del contenido (antes quedaba tapada) y lleva un aviso rojo arriba
  if (ctx.isVoided) {
    drawVoided(doc, x);
    doc.save();
    doc.rect(x, 4, COLUMN_WIDTH, 14).fill('#fee2e2');
    doc.fillColor('#b91c1c').font('Helvetica-Bold').fontSize(7)
      .text('RÉCIPE ANULADO: no tiene validez. Verifica su estado con el QR.', x, 8, { width: COLUMN_WIDTH, align: 'center', lineBreak: false });
    doc.restore();
  }
}

function drawRecipe(doc, prescription, ctx) {
  const blocks = buildBlocks(doc, prescription);
  const left = paginate(blocks.recipe, BODY_BOTTOM - BODY_TOP);
  const right = paginate(blocks.indications, BODY_BOTTOM - BODY_TOP);
  const pageCount = Math.max(left.length, right.length);

  for (let i = 0; i < pageCount; i++) {
    if (i > 0) doc.addPage();
    doc.save();
    doc.strokeColor('#94a3b8').lineWidth(0.8).dash(4, { space: 4 })
      .moveTo(PAGE.width / 2, 22).lineTo(PAGE.width / 2, PAGE.height - 22).stroke();
    doc.restore();
    const pageCtx = { ...ctx, page: i + 1, pageCount };
    drawColumn(doc, COLUMNS.left, 'RÉCIPE', left[i] || [], pageCtx);
    drawColumn(doc, COLUMNS.right, 'INDICACIONES', right[i] || [], pageCtx);
  }
}

module.exports = { drawRecipe, paginate };
