const { recipients, buildNewDoctorEmail, notifyNewDoctor } = require('../../../src/services/newDoctorAlertService');

describe('Aviso de médico nuevo', () => {
  test('sin NEW_DOCTOR_ALERT_EMAIL no envía nada', async () => {
    const send = jest.fn();
    expect(await notifyNewDoctor({ firstName: 'Ana' }, { env: {}, send })).toEqual({ skipped: true });
    expect(send).not.toHaveBeenCalled();
  });

  test('acepta varias direcciones y descarta las inválidas', () => {
    expect(recipients({ NEW_DOCTOR_ALERT_EMAIL: 'a@citamedve.app, malo, b@citamedve.app' })).toEqual(['a@citamedve.app', 'b@citamedve.app']);
  });

  test('envía a cada dirección con nombre, MPPS y enlace a la cola', async () => {
    const send = jest.fn().mockResolvedValue({ success: true });
    const env = { NEW_DOCTOR_ALERT_EMAIL: 'a@citamedve.app,b@citamedve.app', FRONTEND_URL: 'https://app.citamedve.app/' };
    await notifyNewDoctor({ firstName: 'Ana', lastName: 'Pérez', email: 'ana@x.com', mppsNumber: '12345' }, { env, send });
    expect(send).toHaveBeenCalledTimes(2);
    const msg = send.mock.calls[0][0];
    expect(msg.subject).toBe('Nuevo médico por aprobar: Ana Pérez');
    expect(msg.html).toContain('12345');
    expect(msg.html).toContain('https://app.citamedve.app/admin/verificacion');
  });

  test('escapa el HTML del nombre', () => {
    expect(buildNewDoctorEmail({ firstName: '<b>x</b>' }).html).not.toContain('<b>x</b>');
  });
});
