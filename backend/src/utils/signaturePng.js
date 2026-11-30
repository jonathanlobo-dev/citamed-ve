/**
 * signaturePng.js - CITAMED.VE
 * Valida y limpia el PNG de la firma o el sello. El generador de PDF descomprime el PNG más tarde y
 * un archivo dañado puede tumbar el servidor, así que aquí se revisa completo antes de guardarlo.
 * Solo quedan los datos de la imagen: se descartan los metadatos (ubicación, equipo, etc.).
 */

const zlib = require('zlib');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_BYTES = 500 * 1024;
const MAX_SIDE = 1200;

function invalid(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(header, pixels) {
  return Buffer.concat([
    PNG_SIGNATURE, chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))
  ]);
}

function cleanSignaturePng(buffer) {
  const damaged = () => invalid('La imagen está dañada o no es un PNG válido. Vuelve a elegirla.');
  if (!Buffer.isBuffer(buffer) || buffer.length < 45 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) throw damaged();
  if (buffer.length > MAX_BYTES) throw invalid('La imagen pesa demasiado (máximo 500 KB)');

  let pos = 8;
  let header = null;
  const parts = [];
  while (pos + 12 <= buffer.length) {
    const end = pos + 8 + buffer.readUInt32BE(pos);
    if (end + 4 > buffer.length) throw damaged();
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, end);
    if (type === 'IEND') break;
    if (type === 'IHDR') header = data;
    if (type === 'IDAT') parts.push(data);
    pos = end + 4;
  }
  if (!header || header.length !== 13 || parts.length === 0) throw damaged();

  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  if (!width || !height || width > MAX_SIDE || height > MAX_SIDE) {
    throw invalid(`La imagen es demasiado grande (máximo ${MAX_SIDE} píxeles por lado)`);
  }
  // Solo 8 bits por color, RGB o RGBA y sin entrelazado: lo que genera la pantalla
  const bytesPerPixel = { 2: 3, 6: 4 }[header[9]];
  if (header[8] !== 8 || !bytesPerPixel || header[10] || header[11] || header[12]) throw damaged();

  const row = width * bytesPerPixel + 1;
  let pixels;
  try {
    pixels = zlib.inflateSync(Buffer.concat(parts), { maxOutputLength: row * height });
  } catch {
    throw damaged();
  }
  if (pixels.length !== row * height) throw damaged();
  for (let y = 0; y < height; y++) if (pixels[y * row] > 4) throw damaged();

  return encodePng(Buffer.from(header), pixels);
}

module.exports = { cleanSignaturePng, encodePng, MAX_BYTES, MAX_SIDE };
