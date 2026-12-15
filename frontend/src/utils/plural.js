/** «1 cobro», «4 cobros»: evita los «cobro(s)» en los textos. */
export function plural(n, singular, pluralForm) {
  const count = Number(n) || 0;
  return `${count} ${count === 1 ? singular : pluralForm || `${singular}s`}`;
}
