const { parseAllergens } = require('../../../src/utils/allergyText');

describe('parseAllergens', () => {
  it('separa por comas y quita espacios', () => {
    expect(parseAllergens('Penicilina, Mariscos')).toEqual(['Penicilina', 'Mariscos']);
  });
  it('ignora respuestas negativas vistas en producción', () => {
    expect(parseAllergens(['Ninguna'])).toEqual([]);
    expect(parseAllergens('NADA')).toEqual([]);
    expect(parseAllergens('No')).toEqual([]);
  });
  it('no repite', () => {
    expect(parseAllergens('Látex, látex')).toEqual(['Látex']);
  });
});
