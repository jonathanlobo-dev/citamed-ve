import { describe, it, expect } from 'vitest';
import { realAddress, displayAddress, ADDRESS_PENDING_TEXT } from './clinicAddress';

describe('clinicAddress', () => {
  it('descarta el texto de relleno y los vacíos', () => {
    expect(realAddress('Consultorio Principal')).toBeNull();
    expect(realAddress('  consultorio principal ')).toBeNull();
    expect(realAddress('Av. Principal, Caracas')).toBeNull();
    expect(realAddress('')).toBeNull();
    expect(realAddress(null)).toBeNull();
  });

  it('conserva una dirección real', () => {
    expect(realAddress('Av. Francisco de Miranda, Torre B')).toBe('Av. Francisco de Miranda, Torre B');
  });

  it('usa el primer candidato real o "Dirección por confirmar"', () => {
    expect(displayAddress(null, 'Consultorio Principal', 'Calle 5')).toBe('Calle 5');
    expect(displayAddress(null, 'Consultorio Principal')).toBe(ADDRESS_PENDING_TEXT);
  });
});
