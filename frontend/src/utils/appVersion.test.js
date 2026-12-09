import { describe, test, expect } from 'vitest';
import { mainBundleFrom } from './appVersion';

describe('mainBundleFrom', () => {
  test('encuentra el archivo principal del HTML', () => {
    expect(mainBundleFrom('<script type="module" crossorigin src="/assets/index-BslZ8SfX.js"></script>')).toBe('/assets/index-BslZ8SfX.js');
    expect(mainBundleFrom('<script src="/assets/vendor-react-1.js"></script>')).toBe(null);
    expect(mainBundleFrom('')).toBe(null);
  });
});
