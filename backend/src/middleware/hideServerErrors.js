/**
 * hideServerErrors - CitaMed
 * Muchos controladores responden { message: error.message } en un 500. Si el error viene de la
 * base de datos, ese texto expone tablas y columnas. Aquí, en toda respuesta 5xx, el mensaje
 * técnico se cambia por uno genérico (el detalle sigue en los registros del servidor).
 */
const GENERIC = 'Ocurrió un error en el servidor. Intenta de nuevo en un momento.';
const TECHNICAL = /(sequelize|relation "|column "|violates|syntax|invalid input|does not exist|duplicate key|null value in|SQL|ECONN|timeout|undefined|Cannot read|is not a function)/i;

function cleanBody(status, body) {
  if (status < 500 || !body || typeof body !== 'object') return body;
  const out = { ...body };
  if (typeof out.message === 'string' && TECHNICAL.test(out.message)) out.message = GENERIC;
  // En un 5xx el campo error siempre trae el detalle técnico del fallo
  if (out.error !== undefined) delete out.error;
  delete out.stack;
  return out;
}

function hideServerErrors(req, res, next) {
  const json = res.json.bind(res);
  res.json = (body) => json(cleanBody(res.statusCode, body));
  next();
}

module.exports = { hideServerErrors, cleanBody, GENERIC };
