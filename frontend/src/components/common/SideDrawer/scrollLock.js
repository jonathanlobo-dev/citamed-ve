/**
 * Bloqueo del desplazamiento de la página mientras haya paneles abiertos. Se cuentan los paneles:
 * si cada uno guardara el estado anterior, dos que se cierran juntos dejaban la página bloqueada.
 */
let openPanels = 0;
let original = '';

export function lockScroll(style = document.body.style) {
  if (openPanels === 0) { original = style.overflow; style.overflow = 'hidden'; }
  openPanels += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openPanels -= 1;
    if (openPanels === 0) style.overflow = original;
  };
}
