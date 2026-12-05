// El controlador de calificaciones importaba mal el logger y nunca respondía (QA Nacho 05/12)
const fs = require('fs');
const path = require('path');

test('reviewsController usa el logger exportado por config/logger', () => {
  const { logger } = require('../../../src/config/logger');
  expect(typeof logger.error).toBe('function');
  const src = fs.readFileSync(path.join(__dirname, '../../../src/controllers/reviewsController.js'), 'utf8');
  expect(src).toMatch(/const \{ logger \} = require\('\.\.\/config\/logger'\)/);
});

test('reputationService no pide gender a doctor_profiles (la columna vive en users)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../../src/services/reputationService.js'), 'utf8');
  expect(src).not.toMatch(/'gender'/);
});

test('createReview pasa la cita, el paciente y los datos en el orden del servicio', async () => {
  jest.resetModules();
  const create = jest.fn().mockResolvedValue({ id: 1 });
  jest.doMock('../../../src/services/reputationService', () => ({ createReview: create }));
  const c = require('../../../src/controllers/reviewsController');
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  await c.createReview({ user: { id: 713 }, body: { appointmentId: '547', overallRating: 5 } }, res);
  expect(create).toHaveBeenCalledWith(547, 713, { appointmentId: '547', overallRating: 5 });
  expect(res.status).toHaveBeenCalledWith(201);
});
