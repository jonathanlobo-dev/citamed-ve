/* global HTMLRewriter */
/**
 * Vista previa de enlaces en WhatsApp y otras apps - CITAMED.VE
 * Los robots que arman la tarjeta no ejecutan JavaScript: solo a ellos se les cambian las etiquetas.
 * Las personas reciben la página intacta y sin esperar al servidor.
 * Privacidad: nunca lleva el nombre del paciente ni datos clínicos.
 */

const BOTS = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|skypeuripreview|applebot|googlebot|bingbot|viber/i;

export const isBot = (request) => BOTS.test(request.headers.get('user-agent') || '');

function apiBase(env, url) {
  if (env.VITE_API_URL) return env.VITE_API_URL.replace(/\/$/, '');
  if (url.hostname.endsWith('citamedve.app')) return 'https://api.citamedve.app/api';
  return 'https://citamed-api.onrender.com/api';
}

const escapeAttr = (value) => String(value || '')
  .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function fetchData(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const body = await res.json();
    return body?.success ? body.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Logo del médico; si no hay, el primero que sirva (logo de la clínica, foto); si no, el ícono de CitaMed */
function pickImage(api, origin, logoPath, ...others) {
  if (logoPath) return api + logoPath;
  return others.find((url) => /^https:\/\//.test(url || '')) || `${origin}/icons/icon-512.png`;
}

const DOCUMENTS = {
  prescription: 'Récipe médico',
  lab_order: 'Orden de exámenes',
  rest_note: 'Reposo médico',
  certificate: 'Constancia médica',
  medical_report: 'Informe médico',
  payment_receipt: 'Recibo de pago',
  plan_receipt: 'Recibo de pago'
};

export function documentMeta(data, api, origin) {
  // La tarjeta lleva la marca del consultorio; sin nombre propio, la del médico
  const clinic = data.clinicName && data.clinicName !== 'Consultorio Médico' ? data.clinicName : null;
  const brand = clinic || data.doctorName || 'CitaMed';
  const doctor = [data.doctorName, data.specialty].filter(Boolean).join(', ');
  return {
    title: `${DOCUMENTS[data.type] || 'Documento médico'} | ${brand}`,
    description: `${data.valid ? '' : 'ANULADO. '}${doctor ? `${doctor}. ` : ''}Abre el enlace para verlo o verificar su autenticidad.`,
    image: pickImage(api, origin, data.logoPath, data.clinicLogoUrl, data.doctorPhoto),
    siteName: brand
  };
}

export function appointmentMeta(data, api, origin) {
  return {
    title: `Tu cita con ${data.doctorName}`,
    description: `${data.specialty}. ${data.clinicName}. Abre el enlace para confirmar o cancelar tu asistencia.`,
    image: pickImage(api, origin, data.logoPath, data.doctorPhoto)
  };
}

export async function withPreview(context, path, buildMeta) {
  const page = await context.next();
  if (!isBot(context.request) || !(page.headers.get('content-type') || '').includes('text/html')) return page;
  const url = new URL(context.request.url);
  const api = apiBase(context.env, url);
  const data = await fetchData(api + path);
  if (!data) return page;

  const meta = buildMeta(data, api, url.origin);
  const tags = [
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', meta.siteName || 'CitaMed'],
    ['property', 'og:title', meta.title],
    ['property', 'og:description', meta.description],
    ['property', 'og:image', meta.image],
    ['property', 'og:url', url.origin + url.pathname],
    ['name', 'twitter:card', 'summary'],
    ['name', 'robots', 'noindex']
  ].map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escapeAttr(value)}">`).join('');

  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(meta.title); } })
    .on('meta[name="description"]', { element(el) { el.setAttribute('content', meta.description); } })
    .on('head', { element(el) { el.append(tags, { html: true }); } })
    .transform(page);
}
