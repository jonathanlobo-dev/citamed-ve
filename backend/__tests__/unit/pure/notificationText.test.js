const { whenText, reportedPaymentText, movedByClinicText } = require('../../../src/utils/notificationText');

describe('whenText', () => {
  test('mañana y tarde en formato de Caracas', () => {
    expect(whenText('2026-12-09', '08:00:00')).toBe('9/12 a las 8:00 a. m.');
    expect(whenText('2026-12-09', '13:30')).toBe('9/12 a las 1:30 p. m.');
    expect(whenText('2026-01-05', '12:15')).toBe('5/1 a las 12:15 p. m.');
    expect(whenText('2026-01-05', '00:10')).toBe('5/1 a las 12:10 a. m.');
  });
  test('sin fecha devuelve solo la hora', () => {
    expect(whenText(null, '09:00')).toBe('9:00 a. m.');
  });
});

describe('reportedPaymentText', () => {
  test('en bolívares dice los dos montos', () => {
    expect(reportedPaymentText('Rosa Prueba', { amountUsd: '45.00', amountVes: '42680.87', method: 'pago_movil' }))
      .toBe('Rosa Prueba reportó $45,00 por pago móvil (Bs. 42.680,87). Confírmalo en Cobros.');
  });
  test('en dólares dice solo dólares', () => {
    expect(reportedPaymentText('Rosa', { amountUsd: 20, amountVes: null, method: 'zelle' }))
      .toBe('Rosa reportó $20,00 por Zelle. Confírmalo en Cobros.');
  });
});

describe('movedByClinicText', () => {
  const before = { appointmentDate: '2026-12-28', appointmentTime: '08:00:00' };
  const after = { appointmentDate: '2026-12-29', appointmentTime: '14:30' };
  test('dice de cuándo a cuándo y el motivo', () => {
    expect(movedByClinicText(before, after, 'Tengo una cirugía.'))
      .toBe('El consultorio pasó tu cita del 28/12 a las 8:00 a. m. al 29/12 a las 2:30 p. m. Motivo: Tengo una cirugía. Si no puedes, cámbiala en Mis citas.');
  });
  test('sin motivo no lo menciona', () => {
    expect(movedByClinicText(before, after, ' ')).not.toMatch('Motivo');
  });
});
