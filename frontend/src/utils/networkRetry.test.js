import { describe, test, expect } from 'vitest';
import { shouldRetryRequest, isNetworkFailure } from './networkRetry';

const timeout = (method, extra = {}) => ({ code: 'ECONNABORTED', config: { method, ...extra } });

describe('reintento con conexión lenta', () => {
  test('una lectura cortada se reintenta una vez', () => {
    expect(shouldRetryRequest(timeout('get'))).toBe(true);
    expect(shouldRetryRequest(timeout('get', { __citamedRetried: true }))).toBe(false);
  });
  test('lo que guarda nunca se repite solo', () => {
    for (const m of ['post', 'put', 'patch', 'delete']) expect(shouldRetryRequest(timeout(m))).toBe(false);
  });
  test('si el servidor respondió (aunque sea error) no es falla de red', () => {
    const e = { response: { status: 500 }, config: { method: 'get' } };
    expect(isNetworkFailure(e)).toBe(false);
    expect(shouldRetryRequest(e)).toBe(false);
  });
  test('una petición cancelada no se reintenta', () => {
    expect(shouldRetryRequest({ code: 'ERR_CANCELED', config: { method: 'get' } })).toBe(false);
  });
});
