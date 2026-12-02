/**
 * Estilos fijos de la página pública del médico (/dr/:slug). Solo estos tres:
 * citamed (por defecto), lila y sobrio. Cualquier otro valor se ignora.
 */
const PUBLIC_THEMES = ['citamed', 'lila', 'sobrio'];
const DEFAULT_PUBLIC_THEME = 'citamed';

const normalizePublicTheme = (value) => (PUBLIC_THEMES.includes(value) ? value : DEFAULT_PUBLIC_THEME);

module.exports = { PUBLIC_THEMES, DEFAULT_PUBLIC_THEME, normalizePublicTheme };
