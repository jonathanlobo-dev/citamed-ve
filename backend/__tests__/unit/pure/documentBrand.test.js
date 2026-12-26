// Marca del consultorio en el visor y en la vista previa de los enlaces
const db = require('../../../src/models');
const { getBrand } = require('../../../src/services/sharedDocumentService');
const { extractDoctorData } = require('../../../src/services/pdf/pdfLayout');

const CODE = '4CD45F40FEBD1B50';

describe('marca del consultorio', () => {
  afterEach(() => jest.restoreAllMocks());

  function setup({ header = null, clinic = null, profile = {} } = {}) {
    jest.spyOn(db.Prescription, 'findOne').mockResolvedValue({ doctorId: 5, appointmentId: 9, issuedHeader: header });
    jest.spyOn(db.DoctorSignatureImage, 'findOne').mockResolvedValue(null);
    jest.spyOn(db.DoctorProfile, 'findOne').mockResolvedValue(profile);
    return jest.spyOn(db.Appointment, 'findByPk').mockResolvedValue({ clinic });
  }

  test('pide solo columnas que existen en las tablas', async () => {
    const appointment = setup();
    await getBrand(CODE);
    appointment.mock.calls[0][1].include[0].attributes.forEach((a) => expect(db.Clinic.rawAttributes).toHaveProperty(a));
    db.DoctorProfile.findOne.mock.calls[0][0].attributes.forEach((a) => expect(db.DoctorProfile.rawAttributes).toHaveProperty(a));
  });

  test('manda el nombre con que se emitió; el logo de la clínica solo si es https', async () => {
    setup({ header: { clinicDisplay: 'Clínica Sol', logoImageId: 7 }, clinic: { commercialName: 'Otro nombre', logoUrl: 'http://x.test/l.png' } });
    expect(await getBrand(CODE)).toEqual({ clinicName: 'Clínica Sol', logoPath: '/public/logos/7', clinicLogoUrl: null, doctorPhoto: null });
  });

  test('sin encabezado guardado usa la clínica de la cita', async () => {
    setup({ clinic: { commercialName: 'Clínica Sol', logoUrl: 'https://x.test/l.png' }, profile: { clinicName: 'Consultorio propio' } });
    expect(await getBrand(CODE)).toMatchObject({ clinicName: 'Clínica Sol', logoPath: null, clinicLogoUrl: 'https://x.test/l.png' });
  });

  test('el membrete imprime el nombre comercial de la clínica de la cita', () => {
    const doctor = { doctorProfile: { clinicName: 'Consultorio propio' } };
    expect(extractDoctorData(doctor, { clinic: { commercialName: 'Clínica Sol' } }).clinicDisplay).toBe('Clínica Sol');
    expect(extractDoctorData(doctor, {}).clinicDisplay).toBe('Consultorio propio');
  });
});
