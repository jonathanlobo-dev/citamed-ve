import { describe, expect, test } from 'vitest';
import { onRequest } from '../../functions/assets/[[path]].js';

const run = (type) => onRequest({ next: async () => new Response('x', { headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' } }) });

describe('archivos de /assets/', () => {
  test('un archivo real pasa igual, con su caché', async () => {
    const r = await run('application/javascript');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toContain('immutable');
  });
  test('si llega la página de inicio, responde 404 y no se guarda', async () => {
    const r = await run('text/html; charset=utf-8');
    expect(r.status).toBe(404);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
});
