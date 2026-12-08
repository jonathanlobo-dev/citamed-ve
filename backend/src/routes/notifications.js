/**
 * Bandeja de avisos (campanita) - CitaMed
 */
const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const notificationService = require('../services/notificationService');

router.use(authenticateToken);

const idOf = (req) => {
  const id = Number.parseInt(req.params.id, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
};

router.get('/', async (req, res) => {
  try {
    res.json({ success: true, data: await notificationService.list(req.user.id) });
  } catch {
    res.status(500).json({ success: false, message: 'No se pudieron cargar los avisos' });
  }
});

router.put('/read-all', async (req, res) => {
  try {
    await notificationService.markAllRead(req.user.id);
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, message: 'No se pudo marcar como leídos' });
  }
});

router.put('/:id/read', async (req, res) => {
  const id = idOf(req);
  if (!id) return res.status(400).json({ success: false, message: 'Aviso no válido' });
  try {
    await notificationService.markRead(req.user.id, id);
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, message: 'No se pudo marcar como leído' });
  }
});

router.delete('/:id', async (req, res) => {
  const id = idOf(req);
  if (!id) return res.status(400).json({ success: false, message: 'Aviso no válido' });
  try {
    await notificationService.remove(req.user.id, id);
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, message: 'No se pudo borrar el aviso' });
  }
});

module.exports = router;
