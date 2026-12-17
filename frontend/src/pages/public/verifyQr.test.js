import { describe, it, expect } from 'vitest';
import { codeFromQrText } from './verifyQr';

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
