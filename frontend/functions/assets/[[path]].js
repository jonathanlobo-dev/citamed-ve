/**
 * /assets/* - CitaMed
 * Durante una publicación puede pedirse un archivo que ese servidor aún no tiene. El sitio respondía la página
 * de inicio con caché de un año, Cloudflare la guardaba en lugar del archivo y la pantalla fallaba.
 * Aquí un archivo que no existe responde 404 y no se guarda.
 */
export async function onRequest({ next }) {
  const response = await next();
  if (!(response.headers.get('content-type') || '').includes('text/html')) return response;
  return new Response('Archivo no encontrado', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
  });
}
