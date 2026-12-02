/**
 * Estilos fijos de la página pública del médico (/dr/:slug). El médico elige uno en Editar perfil.
 * Sin colores libres: las tres combinaciones ya están probadas para que todo se lea bien.
 * La barra con la marca CitaMed no cambia con el estilo.
 */
export const PUBLIC_THEMES = {
  citamed: {
    label: 'CitaMed',
    description: 'Azul marino con verde suave',
    vars: {
      '--pt-page': '#F5F8F9',
      '--pt-primary': '#0D304B',
      '--pt-primary-hover': '#123F62',
      '--pt-soft': '#E3F4EF',
      '--pt-accent': '#00A38F',
      '--pt-accent-text': '#0B5E4F',
      '--pt-accent-bg': '#E3F4EF',
      '--pt-accent-border': '#CBEAE1'
    }
  },
  lila: {
    label: 'Lila',
    description: 'Verde, azul y lila',
    vars: {
      '--pt-page': '#F6F6FC',
      '--pt-primary': '#3E5BB8',
      '--pt-primary-hover': '#344E9F',
      '--pt-soft': '#EAF0FB',
      '--pt-accent': '#5B57B5',
      '--pt-accent-text': '#3C3489',
      '--pt-accent-bg': '#EEEDFE',
      '--pt-accent-border': '#DCD9F7'
    }
  },
  sobrio: {
    label: 'Sobrio',
    description: 'Blanco limpio con verde de acento',
    vars: {
      '--pt-page': '#FFFFFF',
      '--pt-primary': '#0F8A73',
      '--pt-primary-hover': '#0C7461',
      '--pt-soft': '#F1F3F5',
      '--pt-accent': '#0F8A73',
      '--pt-accent-text': '#0B5E4F',
      '--pt-accent-bg': '#F1F3F5',
      '--pt-accent-border': '#E1E5E9'
    }
  }
};

export const DEFAULT_PUBLIC_THEME = 'citamed';

export function publicThemeVars(key) {
  return (PUBLIC_THEMES[key] || PUBLIC_THEMES[DEFAULT_PUBLIC_THEME]).vars;
}
