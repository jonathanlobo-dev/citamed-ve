import { describe, test, expect } from 'vitest';
import { cleanPaper } from './signatureImage';

function image(width, height, paper, ink) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = ink && x >= 5 && x <= 14 && y >= 4 && y <= 7;
      data.set([...(inside ? ink : paper), 255], (y * width + x) * 4);
    }
  }
  return data;
}

describe('Limpieza de la firma', () => {
  test.each([
    ['tinta negra', [255, 255, 255], [10, 10, 10]],
    ['tinta azul', [255, 255, 255], [40, 80, 220]],
    ['papel grisáceo de una foto', [190, 188, 184], [40, 40, 60]]
  ])('%s: borra el papel y recorta', (_, paper, ink) => {
    const data = image(30, 20, paper, ink);
    expect(cleanPaper(data, 30, 20)).toEqual({ x: 5, y: 4, width: 10, height: 4 });
    expect(data[3]).toBe(0);
    expect(data[(5 * 30 + 8) * 4 + 3]).toBe(255);
  });

  test('hoja en blanco', () => {
    expect(cleanPaper(image(30, 20, [250, 250, 250], null), 30, 20)).toBeNull();
  });
});
