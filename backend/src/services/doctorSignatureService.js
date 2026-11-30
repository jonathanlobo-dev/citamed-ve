/**
 * doctorSignatureService.js - CITAMED.VE
 * Firma, sello y logo del médico que se imprimen en récipes y documentos. Son opcionales y solo el propio
 * médico los sube, los ve o los quita.
 */

const db = require('../models');
const { cleanSignaturePng } = require('../utils/signaturePng');

function assertKind(kind) {
  if (!['signature', 'seal', 'logo'].includes(kind)) {
    const err = new Error('Tipo de imagen no válido');
    err.statusCode = 400;
    throw err;
  }
}

function activeRows(doctorId, attributes) {
  return db.DoctorSignatureImage.findAll({ where: { doctorId, active: true }, attributes });
}

/** Imágenes actuales del médico como data URL, para su pantalla de perfil */
async function getMine(user) {
  const out = { signature: null, seal: null, logo: null };
  for (const row of await activeRows(user.id)) {
    out[row.kind] = `data:image/png;base64,${Buffer.from(row.image).toString('base64')}`;
  }
  return out;
}

async function save(user, kind, buffer) {
  assertKind(kind);
  const image = cleanSignaturePng(buffer);
  await db.sequelize.transaction(async (transaction) => {
    await db.DoctorSignatureImage.update({ active: false }, { where: { doctorId: user.id, kind, active: true }, transaction });
    await db.DoctorSignatureImage.create({ doctorId: user.id, kind, image }, { transaction, logging: false });
  });
  return getMine(user);
}

/** Deja de usarse en lo que se emita desde ahora; lo ya emitido no cambia */
async function remove(user, kind) {
  assertKind(kind);
  await db.DoctorSignatureImage.update({ active: false }, { where: { doctorId: user.id, kind, active: true } });
  return getMine(user);
}

/**
 * Ids que quedan fijos en el documento al emitirlo: firma, sello y logo.
 * Si quien emite no es el propio médico (por ejemplo un admin), no se estampan su firma ni su sello.
 */
async function idsForIssue(user, doctorId) {
  const ids = { signatureImageId: null, sealImageId: null, logoImageId: null };
  for (const row of await activeRows(doctorId, ['id', 'kind'])) {
    if (row.kind === 'logo' || user.id === doctorId) ids[`${row.kind}ImageId`] = row.id;
  }
  return ids;
}

/** Logo con el que se emitió; en lo que no guardó encabezado, el logo actual */
async function logoIdFor(doctorId, issuedHeader) {
  if (issuedHeader) return issuedHeader.logoImageId || null;
  const row = await db.DoctorSignatureImage.findOne({ where: { doctorId, kind: 'logo', active: true }, attributes: ['id'] });
  return row ? row.id : null;
}

async function load(where) {
  if (!where.id) return null;
  const row = await db.DoctorSignatureImage.findOne({ where });
  return row ? Buffer.from(row.image) : null;
}

/** Imágenes con las que se emitió un récipe o documento */
async function imagesFor(issued) {
  const { doctorId } = issued;
  const header = issued.issuedHeader || issued.content?.issuedHeader || null;
  return {
    signature: await load({ id: issued.signatureImageId, kind: 'signature', doctorId }),
    seal: await load({ id: issued.sealImageId, kind: 'seal', doctorId }),
    logo: await load({ id: await logoIdFor(doctorId, header), kind: 'logo', doctorId })
  };
}

/** Logo actual del médico, para los recibos */
async function currentLogo(doctorId) {
  return load({ id: await logoIdFor(doctorId), kind: 'logo', doctorId });
}

/** Solo los logos son públicos (vista previa de enlaces); nunca la firma ni el sello */
function publicLogo(id) {
  return load({ id, kind: 'logo' });
}

module.exports = { getMine, save, remove, idsForIssue, imagesFor, logoIdFor, currentLogo, publicLogo };
