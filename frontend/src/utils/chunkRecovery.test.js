import { describe, expect, it } from 'vitest';
import { assetUrls, shouldRetry } from './chunkRecovery';

describe('recuperación de archivos de la app', () => {
  it('toma el archivo del error y los de /assets/, sin repetir', () => {
    const u = 'https://app.citamedve.app/assets/Panel-abc.js';
    const entries = [{ name: u }, { name: 'https://app.citamedve.app/assets/x.css' }, { name: 'https://api.citamedve.app/api/doctors/me' }];
    expect(assetUrls(entries, `Failed to fetch dynamically imported module: ${u}`)).toEqual([u, 'https://app.citamedve.app/assets/x.css']);
  });
  it('no recarga en bucle', () => {
    expect(shouldRetry(null)).toBe(true);
    expect(shouldRetry('1000', 2000)).toBe(false);
    expect(shouldRetry('1000', 70000)).toBe(true);
  });
});
