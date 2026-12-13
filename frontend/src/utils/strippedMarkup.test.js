import { describe, it, expect } from 'vitest';
import { hasStrippedMarkup } from './strippedMarkup';

describe('hasStrippedMarkup', () => {
  it('detecta etiquetas y javascript:', () => {
    expect(hasStrippedMarkup({ bio: 'Hola <b>mundo</b>' })).toBe(true);
    expect(hasStrippedMarkup({ a: [{ b: 'javascript:alert(1)' }] })).toBe(true);
  });
  it('no avisa con texto normal ni comparaciones', () => {
    expect(hasStrippedMarkup({ nota: 'PA < 120 y > 80, 875/125 mg' })).toBe(false);
    expect(hasStrippedMarkup(null)).toBe(false);
  });
  it('ignora contraseñas', () => {
    expect(hasStrippedMarkup({ password: '<abc>' })).toBe(false);
  });
});
