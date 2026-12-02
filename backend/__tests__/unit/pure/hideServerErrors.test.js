const { cleanBody, GENERIC } = require('../../../src/middleware/hideServerErrors');
describe('hideServerErrors', () => {
  it('oculta texto de base de datos en un 500', () => {
    expect(cleanBody(500, { success: false, message: 'column "foo" does not exist' }).message).toBe(GENERIC);
  });
  it('quita el campo error en un 500', () => {
    const out = cleanBody(500, { message: 'Error obteniendo cita', error: 'invalid input syntax for type integer' });
    expect(out.error).toBeUndefined();
    expect(out.message).toBe('Error obteniendo cita');
  });
  it('deja los mensajes de negocio y los 4xx', () => {
    expect(cleanBody(500, { message: 'El médico no tiene horario' }).message).toBe('El médico no tiene horario');
    expect(cleanBody(400, { message: 'null value in column' }).message).toBe('null value in column');
  });
});
