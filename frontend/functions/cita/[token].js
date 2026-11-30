/** Vista previa del enlace de confirmación de cita (/cita/:token) */
import { withPreview, appointmentMeta } from '../_lib/og.js';

export function onRequest(context) {
  const token = String(context.params.token);
  if (!/^[0-9a-f]{20,64}$/i.test(token)) return context.next();
  return withPreview(context, `/public/appointments/${token}`, appointmentMeta);
}
