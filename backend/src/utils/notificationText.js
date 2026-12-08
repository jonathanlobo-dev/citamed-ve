/** "9/12 a las 8:00 a. m." sin pasar la fecha por new Date (en Caracas se corre un día). */
function whenText(date, time) {
  const [, m, d] = String(date || '').split('-');
  const [hh = '0', mm = '00'] = String(time || '').split(':');
  const h = Number(hh);
  const hour = `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  return d ? `${Number(d)}/${Number(m)} a las ${hour}` : hour;
}

module.exports = { whenText };
