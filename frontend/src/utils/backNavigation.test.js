import { describe, test, expect } from 'vitest';
import { showBackButton, homePathFor, hasPreviousScreen } from './backNavigation';

describe('botón Volver', () => {
  const doctor = { role: 'doctor' };
  test('no sale en las pantallas de inicio ni sin sesión', () => {
    for (const p of ['/medico/dashboard', '/medico/dashboard/', '/dashboard', '/asistente', '/admin', '/']) {
      expect(showBackButton(p, doctor)).toBe(false);
    }
    expect(showBackButton('/medico/agenda', null)).toBe(false);
  });
  test('sale en las pantallas internas', () => {
    for (const p of ['/medico/agenda', '/medico/cobros', '/cuenta', '/medico/perfil/editar']) {
      expect(showBackButton(p, doctor)).toBe(true);
    }
  });
  test('sin pantalla anterior va al inicio de su rol', () => {
    expect(homePathFor('doctor')).toBe('/medico/dashboard');
    expect(homePathFor('assistant')).toBe('/asistente');
    expect(homePathFor('patient')).toBe('/dashboard');
    expect(hasPreviousScreen({ idx: 0 })).toBe(false);
    expect(hasPreviousScreen(null)).toBe(false);
    expect(hasPreviousScreen({ idx: 2 })).toBe(true);
  });
});
