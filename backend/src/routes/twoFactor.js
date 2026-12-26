/**
 * Two-Factor Authentication Routes - CITAMED.VE
 * M01 Sub-Partida 2.4.1
 *
 * Rutas para endpoints de 2FA
 */

const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');

const twoFactorController = require('../controllers/twoFactorController');
const twoFactorValidator = require('../validators/twoFactorValidator');
const { authMiddleware } = require('../middleware/auth');
const { auditLog } = require('../middleware/auditMiddleware');

// ============================================================
// RATE LIMITERS
// ============================================================

/**
 * Rate limiter para generar secrets
 * 5 requests por 15 minutos
 */
const generateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 5,
  message: {
    success: false,
    message: 'Demasiadas solicitudes. Intenta en 15 minutos.',
    code: 'RATE_LIMITED'
  },
  standardHeaders: true,
  legacyHeaders: false
});

/** Acciones que piden la contraseña: frena a quien la adivine con una sesión ajena abierta */
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    message: 'Demasiados intentos. Espera 15 minutos.',
    code: 'RATE_LIMITED'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// ============================================================
// RUTAS PROTEGIDAS: cada quien gestiona solo SU cuenta (req.user.id), con cualquier rol.
// El código del inicio de sesión se verifica en POST /api/auth/login/2fa.
// ============================================================

/**
 * @route   POST /api/2fa/generate
 * @desc    Genera secret y QR para configurar 2FA
 * @access  Private (requiere auth)
 */
router.post(
  '/generate',
  authMiddleware,
  generateLimiter,
  twoFactorController.generateSecret
);

/**
 * @route   POST /api/2fa/enable
 * @desc    Activa 2FA después de verificar primer código
 * @access  Private (requiere auth)
 */
router.post(
  '/enable',
  authMiddleware,
  twoFactorValidator.validateEnable,
  auditLog({ action: 'auth.2fa.enabled', resource: 'user', severity: 'warning', trackChanges: true }),
  twoFactorController.enable
);

/**
 * @route   POST /api/2fa/disable
 * @desc    Desactiva 2FA (requiere contraseña)
 * @access  Private (requiere auth)
 */
router.post(
  '/disable',
  authMiddleware,
  passwordLimiter,
  twoFactorValidator.validateDisable,
  auditLog({ action: 'auth.2fa.disabled', resource: 'user', severity: 'warning', trackChanges: true }),
  twoFactorController.disable
);

/**
 * @route   POST /api/2fa/regenerate-backup-codes
 * @desc    Regenera códigos de respaldo (requiere contraseña)
 * @access  Private (requiere auth)
 */
router.post(
  '/regenerate-backup-codes',
  authMiddleware,
  passwordLimiter,
  twoFactorValidator.validateRegenerateBackupCodes,
  twoFactorController.regenerateBackupCodes
);

/**
 * @route   GET /api/2fa/status
 * @desc    Obtiene estado de 2FA del usuario
 * @access  Private (requiere auth)
 */
router.get(
  '/status',
  authMiddleware,
  twoFactorController.getStatus
);

/**
 * @route   GET /api/2fa/history
 * @desc    Obtiene historial de intentos 2FA
 * @access  Private (requiere auth)
 */
router.get(
  '/history',
  authMiddleware,
  twoFactorValidator.validateGetHistory,
  twoFactorController.getHistory
);

module.exports = router;
