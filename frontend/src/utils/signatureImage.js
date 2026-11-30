/**
 * signatureImage.js - CITAMED.VE
 * Prepara la foto de la firma o el sello: quita el fondo claro del papel, recorta lo vacío y la
 * convierte en un PNG transparente pequeño, listo para el PDF.
 */

const MAX_SIDE = 800;

/**
 * Vuelve transparente el papel y devuelve el recuadro con tinta, o null si no hay nada dibujado.
 * Modifica `data` (RGBA). El corte se adapta a la foto: se toma como papel el tono claro más común.
 */
export function cleanPaper(data, width, height) {
  const histogram = new Array(256).fill(0);
  const light = (i) => Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) histogram[light(i)]++;
  let paper = 255;
  let best = 0;
  for (let v = 128; v < 256; v++) if (histogram[v] > best) { best = histogram[v]; paper = v; }
  const transparentFrom = paper - 22; // más claro que esto es papel
  const inkUntil = paper - 60; // más oscuro que esto es tinta

  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      // Una tinta de color (azul, roja) puede ser clara: cuenta la componente más oscura
      const v = Math.min(light(i), Math.min(data[i], data[i + 1], data[i + 2]) + 25);
      if (v >= transparentFrom) data[i + 3] = 0;
      else if (v > inkUntil) data[i + 3] = Math.round(data[i + 3] * (transparentFrom - v) / (transparentFrom - inkUntil));
      if (data[i + 3] > 60) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

const toPng = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

/** keepBackground: el logo conserva sus colores y su fondo; solo se achica */
export async function prepareSignatureImage(file, { keepBackground = false } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error('No pudimos abrir esa imagen. Usa una foto JPG o PNG.');
    }
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let box = { x: 0, y: 0, width: canvas.width, height: canvas.height };
    if (!keepBackground) {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      box = cleanPaper(pixels.data, canvas.width, canvas.height);
      ctx.putImageData(pixels, 0, 0);
    }
    if (!box || box.width < 10 || box.height < 10) {
      throw new Error('No vemos una firma o un sello en esa imagen. Usa una foto sobre papel blanco y con buena luz.');
    }

    // WhatsApp no muestra imágenes pesadas en la vista previa: el logo va más liviano
    const maxBytes = (keepBackground ? 200 : 400) * 1024;
    let side = 600;
    for (;;) {
      const s = Math.min(1, side / Math.max(box.width, box.height));
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(box.width * s));
      out.height = Math.max(1, Math.round(box.height * s));
      out.getContext('2d').drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, out.width, out.height);
      const blob = await toPng(out);
      if (blob && (blob.size <= maxBytes || side <= 200)) return blob;
      if (!blob) throw new Error('No pudimos preparar la imagen');
      side -= 100;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
