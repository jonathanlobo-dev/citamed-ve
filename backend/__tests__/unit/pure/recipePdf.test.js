// Récipe horizontal de dos talones y firma/sello del médico
const { cleanSignaturePng, encodePng } = require('../../../src/utils/signaturePng');
const { paginate } = require('../../../src/services/pdf/recipeLayout');
const { generatePrescriptionPdf } = require('../../../src/services/prescriptionPdfService');
const { generateMedicalDocumentPdf } = require('../../../src/services/medicalDocumentPdfService');

function png(width = 40, height = 20, { filter = 0, rows = height, colorType = 6 } = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = colorType;
  const pixels = Buffer.alloc((width * 4 + 1) * rows, 90);
  for (let y = 0; y < rows; y++) pixels[y * (width * 4 + 1)] = filter;
  return encodePng(header, pixels);
}

const base = (items, extra = {}) => ({
  verificationCode: 'ABCDEF0123456789', status: 'active', createdAt: new Date(), items,
  doctor: { doctorProfile: { firstName: 'Ana', lastName: 'Ruiz', mppsNumber: '123' } },
  patient: { patientProfile: { firstName: 'Luis', lastName: 'Paz' } }, appointment: {}, ...extra
});
const pagesOf = (pdf) => (pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;
const item = (n) => ({ medication: `Medicamento ${n}`, presentation: 'Tabletas 500 mg', dose: '1', frequency: 'cada 8 horas', duration: '7 días', instructions: 'Con comida' });

describe('Imagen de la firma', () => {
  test('acepta un PNG sano', () => expect(cleanSignaturePng(png()).length).toBeGreaterThan(40));
  test.each([
    ['no es PNG', Buffer.alloc(200, 1)],
    ['datos incompletos', png(40, 20, { rows: 10 })],
    ['filtro inválido', png(40, 20, { filter: 9 })],
    ['con paleta', png(40, 20, { colorType: 3 })],
    ['muy grande', png(2000, 5)],
    ['cortado', png().subarray(0, 60)]
  ])('rechaza: %s', (_, buffer) => {
    expect(() => cleanSignaturePng(buffer)).toThrow(expect.objectContaining({ statusCode: 400 }));
  });
});

describe('Récipe en PDF', () => {
  test('es carta horizontal y cabe en una hoja', async () => {
    const pdf = await generatePrescriptionPdf(base([item(1), item(2), item(3)]));
    expect(pdf.toString('latin1')).toContain('/MediaBox [0 0 792 612]');
    expect(pagesOf(pdf)).toBe(1);
  });
  test('con 20 medicamentos pasa a otras hojas en vez de recortar', async () => {
    expect(pagesOf(await generatePrescriptionPdf(base(Array.from({ length: 20 }, (_, i) => item(i)))))).toBeGreaterThan(1);
  });
  test('textos larguísimos sin espacios no lo cuelgan', async () => {
    const pdf = await generatePrescriptionPdf(base([{ medication: 'X'.repeat(300) }], { indications: 'Y'.repeat(2000), patientInstructions: 'z '.repeat(2000) }));
    expect(pagesOf(pdf)).toBeGreaterThan(1);
  });
  test('con firma y sello, también anulado y en documentos médicos', async () => {
    const images = { signature: png(), seal: png(20, 20) };
    const without = await generatePrescriptionPdf(base([item(1)]));
    const withImages = await generatePrescriptionPdf(base([item(1)], { status: 'voided' }), images);
    const count = (pdf) => (pdf.toString('latin1').match(/\/Subtype \/Image/g) || []).length;
    expect(count(withImages)).toBeGreaterThan(count(without));
    const doc = await generateMedicalDocumentPdf({ ...base([]), type: 'certificate', content: {} }, images);
    expect(pagesOf(doc)).toBe(1);
  });
  test('paginar no pierde ninguna línea', () => {
    const blocks = Array.from({ length: 30 }, () => ({ height: 30, gapAfter: 5, lines: [{ height: 15 }, { height: 15 }] }));
    const pages = paginate(blocks, 100);
    expect(pages.flat()).toHaveLength(60);
    expect(pages.flat().every((l) => l.offset + l.height <= 100)).toBe(true);
  });
  test('usa el encabezado guardado al emitir', async () => {
    const header = { doctorFullName: 'Dra. Antes', specialtyName: 'X', mpps: '1', license: 'N/A', clinicDisplay: 'C', addressDisplay: '', phoneDisplay: '' };
    const pdf = await generatePrescriptionPdf(base([item(1)], { issuedHeader: header }));
    expect(pdf.toString('latin1')).toContain('Dra. Antes');
  });
});
