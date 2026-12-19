// Recibo del pago de un plan
const r = require('../../../src/services/planReceiptService');
const db = require('../../../src/models');

const pay = (x = {}) => ({
  id: 7, userId: 3, status: 'approved', receiptNumber: 'PLAN-2026-000001', verificationCode: 'ABCDEF0123456789', payerName: 'Ana <b>Ruiz</b>',
  planId: 'pro', billingCycle: 'monthly', method: 'pago_movil', reference: 'REF998877', paidAt: '2026-12-19', expectedAmountUsd: '45.00',
  reportedAmount: '42334.65', reportedCurrency: 'VES', exchangeRate: '940.7700', reviewedAt: new Date('2026-12-19T16:00:00Z'),
  periodStart: new Date('2026-12-19T16:00:00Z'), periodEnd: new Date('2027-01-19T16:00:00Z'), ...x
});
afterEach(() => jest.restoreAllMocks());

test('montos con formato venezolano', () => {
  expect(r.num(1234567.5)).toBe('1.234.567,50');
  expect(r.num(45)).toBe('45,00');
});

test('el PDF cabe en una página, también con datos largos', async () => {
  const cases = [pay(), pay({ reportedCurrency: 'USD', exchangeRate: null, method: 'zelle' }), pay({ payerName: 'Nombre Largo '.repeat(15), reference: 'X'.repeat(80) })];
  for (const p of cases) {
    const pdf = await r.generatePlanReceiptPdf(p, { email: 'a@b.com' });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect((pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length).toBe(1);
  }
});

test('el correo escapa el nombre y nunca dice que sea una factura', () => {
  const { subject, html } = r.buildReceiptEmail(pay());
  expect(subject).toContain('PLAN-2026-000001');
  expect(html).toContain('&lt;b&gt;');
  expect(html).toContain('Bs. 42.334,65');
  expect(`${subject}${html}`).not.toMatch(/factura/i);
});

test('el médico solo alcanza sus propios pagos y solo si están aprobados', async () => {
  const find = jest.spyOn(db.SubscriptionPayment, 'findOne')
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(pay({ status: 'pending', receiptNumber: null }));
  await expect(r.getReceiptPdf(7, { ownerId: 99 })).rejects.toMatchObject({ statusCode: 404 });
  expect(find.mock.calls[0][0].where).toEqual({ id: 7, userId: 99 });
  await expect(r.getReceiptPdf(7, { ownerId: 3 })).rejects.toMatchObject({ statusCode: 409 });
});

test('un fallo del correo no rompe nada y el adjunto es el PDF', async () => {
  jest.spyOn(db.SubscriptionPayment, 'findOne').mockResolvedValue(pay());
  jest.spyOn(db.User, 'findByPk').mockResolvedValue({ email: 'a@b.com' });
  const send = jest.fn().mockResolvedValue({ success: true });
  await expect(r.sendReceiptEmail(7, { send })).resolves.toEqual({ sent: true });
  expect(send.mock.calls[0][0].attachments[0].filename).toBe('recibo-PLAN-2026-000001.pdf');
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(r.sendReceiptEmail(7, { send: async () => { throw new Error('x'); } })).resolves.toEqual({ sent: false });
});

test('la verificación pública no revela nombre ni referencia', async () => {
  jest.spyOn(db.SubscriptionPayment, 'findOne').mockResolvedValue(pay({ payerName: 'Ana Ruiz' }));
  const v = await r.verifyByCode('ABCDEF0123456789');
  expect(v).toMatchObject({ valid: true, type: 'plan_receipt', payerInitials: 'A. R.' });
  expect(JSON.stringify(v)).not.toMatch(/Ana|REF998877/);
});
