/**
 * doctorSignatureService.js - CITAMED.VE
 * Firma y sello del médico que se imprimen en récipes y documentos. Son opcionales y solo el propio
 * médico los sube, los ve o los quita.
 */

const db = require('../models');
const { cleanSignaturePng } = require('../utils/signaturePng');

function assertKind(kind) {
  if (!['signature', 'seal'].includes(kind)) {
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
  const out = { signature: null, seal: null };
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
 * Ids de firma y sello que quedan fijos en el documento al emitirlo.
 * Si quien emite no es el propio médico (por ejemplo un admin), no se estampa su firma.
 */
async function idsForIssue(user, doctorId) {
  const ids = { signatureImageId: null, sealImageId: null };
  if (user.id !== doctorId) return ids;
  for (const row of await activeRows(doctorId, ['id', 'kind'])) ids[`${row.kind}ImageId`] = row.id;
  return ids;
}

/** Imágenes con las que se emitió un récipe o documento */
async function imagesFor(issued) {
  const load = async (id, kind) => {
    if (!id) return null;
    const row = await db.DoctorSignatureImage.findOne({ where: { id, kind, doctorId: issued.doctorId } });
    return row ? Buffer.from(row.image) : null;
  };
  return {
    signature: await load(issued.signatureImageId, 'signature'),
    seal: await load(issued.sealImageId, 'seal')
  };
}

module.exports = { getMine, save, remove, idsForIssue, imagesFor };
