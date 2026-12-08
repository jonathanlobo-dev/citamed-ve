import { describe, test, expect } from 'vitest';
import { timeAgo } from './timeAgo';

describe('timeAgo', () => {
  const now = Date.parse('2026-12-08T20:00:00Z');
  test('textos cortos en español', () => {
    expect(timeAgo('2026-12-08T19:59:40Z', now)).toBe('Ahora');
    expect(timeAgo('2026-12-08T19:55:00Z', now)).toBe('Hace 5 min');
    expect(timeAgo('2026-12-08T17:00:00Z', now)).toBe('Hace 3 h');
    expect(timeAgo('2026-12-06T20:00:00Z', now)).toBe('Hace 2 d');
    expect(timeAgo('no es fecha', now)).toBe('Ahora');
  });
});
