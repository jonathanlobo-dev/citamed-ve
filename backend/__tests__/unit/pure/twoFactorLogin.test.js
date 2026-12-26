process.env.JWT_SECRET = process.env.JWT_SECRET || 'clave-de-prueba';
jest.mock('../../../src/config/logger', () => ({ logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../src/models/index', () => ({
  User: { findByPk: jest.fn() }, DoctorProfile: {}, PatientProfile: {}, ProviderProfile: {}, sequelize: {},
  TwoFactorAttempt: { countRecentFailures: jest.fn() }
}));
jest.mock('../../../src/services/authService', () => ({}));
jest.mock('../../../src/services/sessionService', () => ({ createSession: jest.fn(), enforceSessionLimit: jest.fn(), recordLoginAttempt: jest.fn() }));
jest.mock('../../../src/services/twoFactorService', () => ({ verifyTwoFactorToken: jest.fn() }));

const jwt = require('jsonwebtoken');
const db = require('../../../src/models/index');
const twoFactorService = require('../../../src/services/twoFactorService');
const { loginWith2FA } = require('../../../src/controllers/authController');
const { createChallenge, readChallenge } = require('../../../src/utils/twoFactorChallenge');
const { tokenPayload } = require('../../../src/utils/tokenFingerprint');

const user = { id: 7, email: 'a@b.co', role: 'admin', password: 'hash-1', twoFactorEnabled: true, isActive: true };

async function call(body) {
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await loginWith2FA({ body, headers: {}, ip: '1.1.1.1' }, res);
  return res;
}

beforeEach(() => {
  jest.clearAllMocks();
  db.User.findByPk.mockResolvedValue(user);
  db.TwoFactorAttempt.countRecentFailures.mockResolvedValue(0);
  twoFactorService.verifyTwoFactorToken.mockResolvedValue({ success: true, method: 'totp' });
});

describe('segundo paso del inicio de sesión', () => {
  test('con el pase y el código correcto entra', async () => {
    const res = await call({ challenge: createChallenge(user), token: '123456' });
    expect(res.code).toBe(200);
    expect(jwt.decode(res.body.data.token).id).toBe(7);
  });

  test('solo con userId y código NO entra (la contraseña no se puede saltar)', async () => {
    const res = await call({ userId: 7, token: '123456' });
    expect(res.code).toBe(401);
    expect(twoFactorService.verifyTwoFactorToken).not.toHaveBeenCalled();
  });

  test('un token de sesión no sirve de pase, y el pase no sirve de sesión', async () => {
    const session = jwt.sign(tokenPayload(user), process.env.JWT_SECRET);
    expect((await call({ challenge: session, token: '123456' })).code).toBe(401);
    const pass = jwt.decode(createChallenge(user));
    expect(pass.id).toBeUndefined();
    expect(pass.pwv).toBeUndefined();
  });

  test('si la contraseña cambió, el pase deja de servir', async () => {
    const challenge = createChallenge({ ...user, password: 'hash-viejo' });
    expect((await call({ challenge, token: '123456' })).code).toBe(401);
    expect(readChallenge('basura')).toBeNull();
  });

  test('tras 8 códigos malos en 15 minutos se frena sin revisar otro', async () => {
    db.TwoFactorAttempt.countRecentFailures.mockResolvedValue(8);
    const res = await call({ challenge: createChallenge(user), token: '123456' });
    expect(res.code).toBe(429);
    expect(twoFactorService.verifyTwoFactorToken).not.toHaveBeenCalled();
  });
});
