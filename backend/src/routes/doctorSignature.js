/**
 * doctorSignature.js - CITAMED.VE
 * Firma y sello del médico. Solo el médico: la asistente queda fuera (auth.js lo deniega por defecto).
 */

const express = require('express');
const router = express.Router();
const db = require('../models');
const service = require('../services/doctorSignatureService');
const { authenticateToken } = require('../middleware/auth');
const { requireRoles } = require('../middleware/rbacMiddleware');
const { creationLimiter, generalLimiter } = require('../middleware/rateLimiter');
const { uploadAttachmentFile, requireFile } = require('../middleware/uploadMiddleware');

async function audit(req, action) {
  try {
    await db.AuditLog.create({
      userId: req.user.id,
      action,
      resource: 'doctor_signature_images',
      resourceId: String(req.user.id),
      method: req.method,
      endpoint: req.originalUrl,
      statusCode: 200,
      ipAddress: req.ip || 'unknown',
      userAgent: req.get('User-Agent') || 'unknown',
      details: { kind: req.params.kind }
    });
  } catch (err) {
    console.warn('[DoctorSignature] auditoría:', err.message);
  }
}

function handler(action, auditAction) {
  return async (req, res) => {
    try {
      const data = await action(req);
      if (auditAction) await audit(req, auditAction);
      res.json({ success: true, data });
    } catch (error) {
      const status = error.statusCode || 500;
      if (status >= 500) console.error('[DoctorSignature] error:', error.message);
      res.status(status).json({ success: false, message: status >= 500 ? 'No pudimos completar la operación' : error.message });
    }
  };
}

router.use(authenticateToken, requireRoles(['doctor']));

router.get('/', generalLimiter, handler((req) => service.getMine(req.user)));
router.post('/:kind', creationLimiter, uploadAttachmentFile, requireFile,
  handler((req) => service.save(req.user, req.params.kind, req.file.buffer), 'doctor.signature.updated'));
router.delete('/:kind', creationLimiter,
  handler((req) => service.remove(req.user, req.params.kind), 'doctor.signature.removed'));

module.exports = router;
