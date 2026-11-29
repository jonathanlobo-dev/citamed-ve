import { describe, test, expect } from 'vitest';
import { normalizeVePhone, buildWhatsAppUrl } from './whatsapp';

describe('normalizeVePhone', () => {
  test.each([
    ['0414-1234567', '584141234567'],
    ['584141234567', '584141234567'],
    ['+58 414 123 4567', '584141234567'],
    ['4141234567', '584141234567'],
    ['', ''],
    [null, ''],
    [undefined, '']
  ])('%s -> %s', (input, expected) => {
    expect(normalizeVePhone(input)).toBe(expected);
  });
});

describe('buildWhatsAppUrl', () => {
  test('arma la URL con mensaje codificado', () => {
    expect(buildWhatsAppUrl('0414-1234567', 'Hola Dr. Pérez')).toBe('https://wa.me/584141234567?text=Hola%20Dr.%20P%C3%A9rez');
  });
  test('sin mensaje no agrega text', () => {
    expect(buildWhatsAppUrl('04141234567')).toBe('https://wa.me/584141234567');
  });
  test('número vacío o inservible devuelve cadena vacía', () => {
    expect(buildWhatsAppUrl('')).toBe('');
    expect(buildWhatsAppUrl('abc')).toBe('');
    expect(buildWhatsAppUrl('123')).toBe('');
  });
});
