/** Vista previa de un documento compartido (/verificar/:code) */
import { withPreview, documentMeta } from '../_lib/og.js';

export function onRequest(context) {
  const code = String(context.params.code);
  // /verificar/email y /verificar/telefono no son documentos
  if (!/^[0-9a-f]{16}$/i.test(code)) return context.next();
  return withPreview(context, `/medical-documents/verify/${code}`, documentMeta);
}
