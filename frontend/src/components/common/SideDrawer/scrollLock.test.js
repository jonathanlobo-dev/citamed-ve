import { describe, expect, it } from 'vitest';
import { lockScroll } from './scrollLock';

describe('lockScroll', () => {
  it('libera la página al cerrar el último panel, en cualquier orden', () => {
    for (const order of [[0, 1], [1, 0]]) {
      const style = { overflow: '' };
      const release = [lockScroll(style), lockScroll(style)];
      release[order[0]]();
      expect(style.overflow).toBe('hidden');
      release[order[0]](); // repetir no descuenta dos veces
      expect(style.overflow).toBe('hidden');
      release[order[1]]();
      expect(style.overflow).toBe('');
    }
  });
});
