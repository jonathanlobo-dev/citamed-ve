// El servidor quita las etiquetas HTML (<b>, <script>...) y "javascript:" de todo texto que recibe,
// por seguridad. Esta función detecta si lo que se va a enviar trae algo así, para avisarle al usuario.
const TAG_RE = /<\/?[a-zA-Z!][^>]*>/;
const JS_RE = /javascript:/i;
const SKIP_KEYS = new Set(['password', 'confirmPassword', 'currentPassword', 'newPassword', 'oldPassword']);

export function hasStrippedMarkup(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return false;
  if (typeof value === 'string') return TAG_RE.test(value) || JS_RE.test(value);
  if (Array.isArray(value)) return value.some((v) => hasStrippedMarkup(v, depth + 1));
  if (typeof value === 'object') {
    if (typeof FormData !== 'undefined' && value instanceof FormData) return false;
    if (typeof Blob !== 'undefined' && value instanceof Blob) return false;
    return Object.entries(value).some(([k, v]) => !SKIP_KEYS.has(k) && hasStrippedMarkup(v, depth + 1));
  }
  return false;
}

export const STRIPPED_MARKUP_MESSAGE = 'Por seguridad, el texto entre < y > (etiquetas) no se guarda.';
