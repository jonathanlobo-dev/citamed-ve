import { describe, test, expect } from 'vitest';
import { buildMapsUrl } from './maps';

describe('buildMapsUrl', () => {
  test('arma la búsqueda con nombre, dirección, ciudad y estado', () => {
    const url = buildMapsUrl({ clinicName: 'Consultorio X', address: 'Villa Roca 3', city: 'Cabudare', state: 'Lara' });
    expect(url).toBe('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Consultorio X, Villa Roca 3, Cabudare, Lara, Venezuela'));
  });
  test('sin dirección no hay enlace', () => {
    expect(buildMapsUrl({ clinicName: 'Consultorio X', city: 'Caracas' })).toBeNull();
    expect(buildMapsUrl({ address: '   ' })).toBeNull();
  });
});
