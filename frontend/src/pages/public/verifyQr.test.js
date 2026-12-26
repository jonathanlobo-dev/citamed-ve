import { describe, it, expect } from 'vitest';
import { codeFromQrText, pathFromQrText } from './verifyQr';

describe('codeFromQrText', () => {
  it('saca el código de un enlace de verificar', () => {
    expect(codeFromQrText('https://app.citamedve.app/verificar/4cd45f40febd1b50')).toBe('4CD45F40FEBD1B50');
  });
  it('acepta la ruta vieja de récipes', () => {
    expect(codeFromQrText('https://app.citamedve.app/verificar-recipe/ABC123')).toBe('ABC123');
  });
  it('acepta el código solo, con espacios', () => {
    expect(codeFromQrText(' 4CD4 5F40 FEBD 1B50 ')).toBe('4CD45F40FEBD1B50');
  });
  it('rechaza textos que no son de CitaMed', () => {
    expect(codeFromQrText('https://otro-sitio.com/hola mundo')).toBeNull();
    expect(codeFromQrText('')).toBeNull();
  });
});

describe('pathFromQrText', () => {
  it('conserva la llave del QR impreso para abrir el PDF', () => {
    expect(pathFromQrText('https://app.citamedve.app/verificar/4CD45F40FEBD1B50#k=Q.aB_-5678901234567890zz')).toBe('/verificar/4CD45F40FEBD1B50#k=Q.aB_-5678901234567890zz');
  });
  it('los QR anteriores, sin llave, abren la ficha', () => {
    expect(pathFromQrText('https://app.citamedve.app/verificar-recipe/4CD45F40FEBD1B50')).toBe('/verificar/4CD45F40FEBD1B50');
    expect(pathFromQrText('https://otro-sitio.com/hola mundo')).toBeNull();
  });
});
