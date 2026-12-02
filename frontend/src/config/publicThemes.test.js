import { describe, test, expect } from 'vitest';
import { PUBLIC_THEMES, publicThemeVars } from './publicThemes';

describe('estilos de la página pública', () => {
  test('son solo tres y todos traen las mismas variables', () => {
    expect(Object.keys(PUBLIC_THEMES)).toEqual(['citamed', 'lila', 'sobrio']);
    const keys = Object.keys(PUBLIC_THEMES.citamed.vars).sort();
    for (const t of Object.values(PUBLIC_THEMES)) expect(Object.keys(t.vars).sort()).toEqual(keys);
  });
  test('un valor desconocido usa el de CitaMed', () => {
    expect(publicThemeVars('neon')).toBe(PUBLIC_THEMES.citamed.vars);
    expect(publicThemeVars(undefined)).toBe(PUBLIC_THEMES.citamed.vars);
    expect(publicThemeVars('lila')).toBe(PUBLIC_THEMES.lila.vars);
  });
});
