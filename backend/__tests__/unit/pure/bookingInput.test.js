const { validateBookingInput, isRealDate, isValidTime, isDatabaseError } = require('../../../src/utils/bookingInput');

const TODAY = '2026-12-13';
const ok = { doctorProfileId: 5, appointmentDate: '2026-12-20', appointmentTime: '09:30' };

describe('validación de reservas (DEF-13)', () => {
  test('una reserva correcta pasa', () => {
    expect(validateBookingInput(ok, TODAY)).toBeNull();
    expect(validateBookingInput({ ...ok, appointmentDate: TODAY }, TODAY)).toBeNull();
  });

  test('fecha que no existe: mensaje claro, no el error de la base', () => {
    const r = validateBookingInput({ ...ok, appointmentDate: '2026-02-30' }, TODAY);
    expect(r.code).toBe('INVALID_DATE');
    expect(r.message).toMatch(/fecha no es válida/);
  });

  test('fecha pasada: mensaje no vacío', () => {
    const r = validateBookingInput({ ...ok, appointmentDate: '2026-12-12' }, TODAY);
    expect(r.code).toBe('PAST_DATE');
    expect(r.message.length).toBeGreaterThan(10);
  });

  test('ids que no son números, o fecha/hora faltantes o mal escritas', () => {
    expect(validateBookingInput({ ...ok, doctorProfileId: 'abc' }, TODAY).code).toBe('INVALID_ID');
    expect(validateBookingInput({ ...ok, clinicId: '5; drop' }, TODAY).code).toBe('INVALID_ID');
    expect(validateBookingInput({ ...ok, doctorProfileId: 0 }, TODAY).code).toBe('INVALID_ID');
    expect(validateBookingInput({ ...ok, appointmentDate: undefined }, TODAY).code).toBe('DATE_REQUIRED');
    expect(validateBookingInput({ ...ok, appointmentTime: '25:00' }, TODAY).code).toBe('INVALID_TIME');
    expect(validateBookingInput({ ...ok, appointmentTime: undefined }, TODAY).code).toBe('TIME_REQUIRED');
  });

  test('ids opcionales vacíos no estorban', () => {
    expect(validateBookingInput({ ...ok, clinicId: null, locationId: '', specialtyId: undefined }, TODAY)).toBeNull();
  });

  test('helpers', () => {
    expect(isRealDate('2028-02-29')).toBe(true);
    expect(isRealDate('2026-02-29')).toBe(false);
    expect(isRealDate('2026-2-3')).toBe(false);
    expect(isValidTime('09:30')).toBe(true);
    expect(isValidTime('09:30:00')).toBe(true);
    expect(isValidTime('9:30')).toBe(false);
  });

  test('reconoce errores del motor de base de datos', () => {
    expect(isDatabaseError({ name: 'SequelizeDatabaseError' })).toBe(true);
    expect(isDatabaseError({ name: 'SequelizeValidationError' })).toBe(true);
    expect(isDatabaseError(new Error('El horario seleccionado no esta disponible'))).toBe(false);
  });
});
