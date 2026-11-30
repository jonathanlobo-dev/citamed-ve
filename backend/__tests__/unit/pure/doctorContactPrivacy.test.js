// El teléfono y el correo personales del médico no llegan al paciente; solo el WhatsApp del consultorio.
const { stripForPatient, hidePersonalContact } = require('../../../src/utils/stripPrivateFields');
const { extractDoctorData } = require('../../../src/services/pdf/pdfLayout');

describe('Contacto personal del médico', () => {
  test('no sale en las citas del paciente y sí el WhatsApp del consultorio', () => {
    const out = stripForPatient({ data: [{
      doctor: { firstName: 'Ana', phone: 'PERSONAL', email: 'PERSONAL', doctorProfile: { phoneNumber: 'PERSONAL', clinicName: 'C' } },
      doctorProfile: { phoneNumber: 'PERSONAL', alternatePhoneNumber: 'PERSONAL', whatsappNumber: '0414' },
      content: { issuedHeader: { phoneDisplay: 'PERSONAL', mpps: '1' } }
    }] });
    expect(JSON.stringify(out)).not.toContain('PERSONAL');
    expect(out.data[0].doctorProfile.whatsappNumber).toBe('0414');
    expect(out.data[0].doctor.doctorProfile.clinicName).toBe('C');
  });
  test('no toca los datos del paciente ni de la clínica', () => {
    const body = { user: { phone: '1', email: 'a' }, patient: { phone: '2' }, clinic: { phone: '3' }, data: { phoneNumber: '4' } };
    expect(stripForPatient(body)).toEqual(body);
  });
  test('las consultas públicas de clínicas no muestran teléfono ni correo, sí el WhatsApp', () => {
    const json = jest.fn();
    const res = { json };
    hidePersonalContact({}, res, () => {});
    res.json({ data: [{ phone: 'P', email: 'P', locations: [{ phone: 'P', whatsapp: 'W' }] }] });
    expect(json).toHaveBeenCalledWith({ data: [{ locations: [{ whatsapp: 'W' }] }] });
  });
  test('los PDF solo imprimen el WhatsApp del consultorio', () => {
    expect(extractDoctorData({ phone: 'P', doctorProfile: { phoneNumber: 'P', whatsappNumber: 'W' } }).phoneDisplay).toBe('W');
    expect(extractDoctorData({ phone: 'P', doctorProfile: { phoneNumber: 'P' } }).phoneDisplay).toBe('');
  });
});
