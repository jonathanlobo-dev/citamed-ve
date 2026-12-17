import { describe, test, expect } from 'vitest';
import { getAccountBanners } from './accountBanners';

const user = (over = {}) => ({ id: 7, email: 'a@b.com', role: 'patient', emailVerified: true, ...over });
const doctor = (profile, over = {}) => user({ role: 'doctor', profile, ...over });
const keys = (u, p = '/dashboard') => getAccountBanners(u, p).map((b) => b.key);

describe('aviso de correo sin verificar', () => {
  test('ya no sale como franja en ninguna pantalla (ahora es una tarjeta)', () => {
    for (const p of ['/dashboard', '/medico/dashboard', '/cuenta', '/paciente/mis-citas']) {
      expect(keys(user({ emailVerified: false }), p)).toEqual([]);
    }
  });
});

describe('aviso de verificación profesional', () => {
  test('médico verificado no ve aviso', () => {
    expect(keys(doctor({ isVerified: true, verificationStatus: 'approved' }))).toEqual([]);
  });
  test.each([['pending', 'info', 'Ver estado'], ['unverified', 'info', 'Ver verificación'], ['documents_incomplete', 'info', 'Subir documentos'], ['rejected', 'danger', 'Subir documentos']])(
    'estado %s: tono %s, botón "%s"',
    (status, tone, label) => {
      const [b] = getAccountBanners(doctor({ isVerified: false, verificationStatus: status }), '/medico/agenda');
      expect(b).toMatchObject({ key: 'doctor', tone, actionLabel: label, to: '/medico/verificacion' });
    }
  );
  test('el aviso dice claramente qué no puede hacer mientras tanto', () => {
    const [b] = getAccountBanners(doctor({ isVerified: false, verificationStatus: 'pending' }), '/medico/agenda');
    expect(b.text).toMatch(/no puedes atender, emitir documentos ni cobrar/);
  });
  test('un estado desconocido se trata como sin verificar', () => {
    expect(keys(doctor({ isVerified: false, verificationStatus: 'raro' }))).toEqual(['doctor']);
  });
  test('correo sin verificar y médico sin verificar: solo sale el profesional', () => {
    expect(keys(doctor({ isVerified: false, verificationStatus: 'pending' }, { emailVerified: false }), '/medico/agenda')).toEqual(['doctor']);
  });
  test('un paciente nunca ve el aviso profesional', () => {
    expect(keys(user({ profile: { isVerified: false } }))).toEqual([]);
  });
});

describe('dónde no se muestran', () => {
  test.each(['/login', '/registro', '/registro?role=doctor', '/forgot-password', '/reset-password', '/verificar/email', '/verificar/telefono', '/activar-asistente/abc', '/cita/xyz'])('%s', (path) => {
    expect(keys(user({ emailVerified: false }), path)).toEqual([]);
  });
  test('la portada y las páginas legales no muestran avisos de cuenta', () => {
    ['/', '/terminos', '/privacidad', '/codigo-etica'].forEach((p) => {
      expect(keys(user({ emailVerified: false }), p)).toEqual([]);
    });
  });
  test('sin sesión no hay avisos', () => {
    expect(getAccountBanners(null, '/dashboard')).toEqual([]);
  });
  test('en el panel del médico no sale el aviso: ahí está la tarjeta de verificación', () => {
    expect(keys(doctor({ isVerified: false, verificationStatus: 'pending' }), '/medico/dashboard')).toEqual([]);
  });
});
