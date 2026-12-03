/**
 * newDoctorAlertService.js - CitaMed
 * Avisa por correo al equipo cuando un médico se registra, para aprobarlo en /admin/verificacion.
 * Apagado si no existe NEW_DOCTOR_ALERT_EMAIL (acepta varias direcciones separadas por coma).
 * El aviso no lleva teléfono ni documentos: solo nombre, correo, MPPS y el enlace a la cola.
 */

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function recipients(env = process.env) {
  return String(env.NEW_DOCTOR_ALERT_EMAIL || '').split(',').map((e) => e.trim()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e));
}

function buildNewDoctorEmail({ firstName, lastName, email, mppsNumber, appUrl }) {
  const name = `${firstName || ''} ${lastName || ''}`.trim() || 'Sin nombre';
  const link = `${String(appUrl || 'https://app.citamedve.app').replace(/\/$/, '')}/admin/verificacion`;
  const rows = [['Nombre', name], ['Correo', email || 'sin correo'], ['MPPS', mppsNumber || 'no indicado']];
  const subject = `Nuevo médico por aprobar: ${name}`;
  const html = `<div style="font-family:Calibri,Arial,sans-serif;max-width:560px">
  <h2 style="margin:0 0 12px;color:#0D304B">Un médico se registró en CitaMed</h2>
  <table style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#6B7280">${esc(k)}</td><td style="padding:3px 0"><strong>${esc(v)}</strong></td></tr>`).join('')}</table>
  <p style="margin:18px 0">Mientras no lo apruebes no puede atender ni recibir citas.</p>
  <a href="${esc(link)}" style="display:inline-block;background:#00B9A5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Abrir la cola de verificación</a>
</div>`;
  return { subject, html };
}

async function notifyNewDoctor(doctor, { env = process.env, send } = {}) {
  const to = recipients(env);
  if (!to.length) return { skipped: true };
  const { subject, html } = buildNewDoctorEmail({ ...doctor, appUrl: env.FRONTEND_URL });
  const sender = send || ((msg) => require('./emailService').sendTransactional(msg));
  for (const addr of to) await sender({ to: addr, subject, html });
  return { sent: to.length };
}

module.exports = { recipients, buildNewDoctorEmail, notifyNewDoctor };
