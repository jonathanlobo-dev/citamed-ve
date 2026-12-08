/**
 * Rutas de notificaciones push - CitaMed
 */
const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const pushService = require('../services/pushService');

// Llave pública para que el navegador se suscriba. enabled=false oculta el botón.
router.get('/public-key', (req, res) => {
  res.json({ success: true, data: { enabled: pushService.enabled, publicKey: pushService.enabled ? pushService.publicKey : null } });
});

router.post('/subscribe', authenticateToken, async (req, res) => {
  if (!pushService.enabled) return res.status(503).json({ success: false, message: 'Avisos no disponibles' });
  try {
    await pushService.save(req.user.id, req.body && req.body.subscription, req.get('user-agent'));
    res.json({ success: true });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : 'No se pudo activar los avisos' });
  }
});

router.post('/unsubscribe', authenticateToken, async (req, res) => {
  try {
    await pushService.remove(req.user.id, req.body && req.body.endpoint);
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, message: 'No se pudo desactivar los avisos' });
  }
});

// Aviso de prueba al propio usuario.
router.post('/test', authenticateToken, async (req, res) => {
  const sent = await pushService.sendToUser(req.user.id, {
    title: 'CitaMed',
    body: 'Listo. Así te avisaremos cuando sea tu turno.',
    url: '/paciente/mis-citas',
    tag: 'prueba'
  });
  res.json({ success: true, data: { sent } });
});

module.exports = router;
