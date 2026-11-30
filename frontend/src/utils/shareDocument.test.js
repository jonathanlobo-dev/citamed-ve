import { describe, test, expect, vi, beforeAll } from 'vitest';

let normalizePhone58;
beforeAll(async () => {
  vi.stubGlobal('window', { location: { origin: 'https://app.citamedve.app' } });
  ({ normalizePhone58 } = await import('./shareDocument.js'));
});

describe('normalizePhone58 (enlace de WhatsApp)', () => {
  test.each([
    ['+58 412-1234567', '584121234567'],
    ['+584121234567', '584121234567'],
    ['584121234567', '584121234567'],
    ['0412-1234567', '584121234567'],
    ['04121234567', '584121234567'],
    ['4121234567', '584121234567'],
    ['(0414) 123 45 67', '584141234567'],
    ['0212-5551234', '582125551234'],
    [4121234567, '584121234567']
  ])('%p => %p', (input, expected) => {
    expect(normalizePhone58(input)).toBe(expected);
  });
  test.each([[''], [null], [undefined]])('%p => vacío', (v) => {
    expect(normalizePhone58(v)).toBe('');
  });
});

describe('shareDocument (médico con teléfono del paciente)', () => {
  const base = { type: 'lab_order', documentId: 1, verificationCode: 'ABCD', patientName: 'Ana', doctorName: 'Dra. Luz', date: '30/11/2026', patientPhone: '04121234567' };
  const textOf = (url) => decodeURIComponent(url.split('text=')[1]);

  test('abre el chat con el enlace con llave después de #', async () => {
    const { shareDocument } = await import('./shareDocument.js');
    window.open = vi.fn(() => ({}));
    await shareDocument({ ...base, shareKey: 'k1.firma' });
    const url = window.open.mock.calls[0][0];
    expect(url).toContain('wa.me/584121234567');
    expect(textOf(url)).toContain('/verificar/ABCD#k=k1.firma');
    expect(textOf(url)).toContain('emitida');
  });

  test('si el navegador bloquea la pestaña usa la misma, sin ciclo infinito', async () => {
    const { shareDocument } = await import('./shareDocument.js');
    window.open = vi.fn(() => null);
    await shareDocument({ ...base, shareKey: 'k1.firma' });
    expect(window.open).toHaveBeenCalledTimes(1);
    expect(window.location.href).toContain('wa.me/');
  });
});
