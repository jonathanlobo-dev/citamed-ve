// Cédula del médico: lectura del texto que escribe y comparación con el SACS.
const { parseCedula, cedulaDigits } = require('../../../src/utils/cedula');
const { compareWithDoctor, sacsDecision } = require('../../../src/services/sacsService');

describe('parseCedula', () => {
  test.each([
    ['12345678', undefined, { type: 'V', number: '12345678' }],
    ['V-12.345.678', undefined, { type: 'V', number: '12345678' }],
    ['e 81234567', undefined, { type: 'E', number: '81234567' }],
    ['12345678', 'E', { type: 'E', number: '12345678' }],
    [' v012345678 ', undefined, { type: 'V', number: '12345678' }]
  ])('%s (%s)', (input, hint, out) => expect(parseCedula(input, hint)).toEqual(out));

  test.each(['', null, 'abc', '123', 'X-12345678', '12345678901', '00001234'])('rechaza %p', (v) => {
    expect(parseCedula(v)).toBeNull();
  });

  test('solo dígitos para comparar con el SACS', () => expect(cedulaDigits('V-08.123.456')).toBe('8123456'));
});

describe('compareWithDoctor con cédula', () => {
  const sacs = [
    { matricula: 'MPPS-21038', profesion: 'MÉDICO(A) CIRUJANO(A)', nombre: 'FRERIDA', apellido: 'QUINTERO', cedula: '7123456' },
    { matricula: 'MPPS-21038', profesion: 'T.S.U. EN ENFERMERÍA', nombre: 'ANA', apellido: 'PEREZ', cedula: '9000000' }
  ];
  const base = { matricula: 'MPPS-21038' };

  test('cédula, nombre y apellido iguales: coincide sin aviso', () => {
    const r = compareWithDoctor(sacs, { ...base, firstName: 'Frerida', lastName: 'Quintero', cedula: 'V-7.123.456' });
    expect(r).toMatchObject({ status: 'match', cedulaMatch: true });
    expect(r.nameWarning).toBeUndefined();
  });

  test('cédula y apellido iguales, nombre distinto (Inerida / Frerida): coincide con aviso al admin', () => {
    const r = compareWithDoctor(sacs, { ...base, firstName: 'Inerida', lastName: 'Quintero', cedula: '7123456' });
    expect(r).toMatchObject({ status: 'match', cedulaMatch: true, nameWarning: true });
    expect(sacsDecision(r.status).documentsRequired).toBe(false);
  });

  test('cédula igual y apellido distinto: lo revisa el admin, sin pedir documentos', () => {
    const r = compareWithDoctor(sacs, { ...base, firstName: 'Frerida', lastName: 'Gómez', cedula: '7123456' });
    expect(r.status).toBe('cedula_review');
    expect(sacsDecision('cedula_review')).toEqual({ documentsRequired: false, verificationStatus: 'pending' });
  });

  test('cédula distinta: no coincide y se piden documentos, aunque el nombre sea igual', () => {
    const r = compareWithDoctor(sacs, { ...base, firstName: 'Frerida', lastName: 'Quintero', cedula: '11111111' });
    expect(r.status).toBe('cedula_mismatch');
    expect(sacsDecision(r.status).documentsRequired).toBe(true);
  });

  test('la cédula de alguien que no es médico no sirve', () => {
    const r = compareWithDoctor(sacs, { ...base, firstName: 'Ana', lastName: 'Perez', cedula: '9000000' });
    expect(r.status).toBe('cedula_mismatch');
  });

  test('sin cédula se compara por nombre, como antes', () => {
    expect(compareWithDoctor(sacs, { ...base, firstName: 'Frerida', lastName: 'Quintero' }).status).toBe('match');
    expect(compareWithDoctor(sacs, { ...base, firstName: 'Inerida', lastName: 'Quintero' }).status).toBe('name_mismatch');
  });
});
