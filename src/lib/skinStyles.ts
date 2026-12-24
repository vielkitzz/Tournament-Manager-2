import type { SkinExtras, SkinGradient } from '@/hooks/useSkin';

export const SKIN_STYLES = [
  { id: 'flat', label: 'Flat', description: 'Simples, sem relevo', extras: { radius: 0.6, shadowIntensity: 0, surfaceOpacity: 1, glassBlur: 0, borderWidth: 1, relief: 0 } },
  { id: '3d', label: '3D', description: 'Profundidade e relevo', extras: { radius: 1, shadowIntensity: 1.2, surfaceOpacity: 1, glassBlur: 0, borderWidth: 1, relief: 6 } },
  { id: 'transparent', label: 'Transparência', description: 'Superfícies leves', extras: { radius: 0.8, shadowIntensity: 0.3, surfaceOpacity: 0.65, glassBlur: 0, borderWidth: 1, relief: 0 } },
  { id: 'glass', label: 'Glassmorfismo', description: 'Vidro fosco e desfoque', extras: { radius: 1.2, shadowIntensity: 0.8, surfaceOpacity: 0.45, glassBlur: 16, borderWidth: 1, relief: 0 } },
  { id: 'editorial', label: 'Editorial', description: 'Tipografia e linhas marcantes', extras: { radius: 0, shadowIntensity: 0, surfaceOpacity: 1, glassBlur: 0, borderWidth: 2, relief: 0, fontHeading: 'Georgia', letterSpacing: -0.02 } },
] as const;
export const GOOGLE_FONTS = ['Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'Nunito', 'DM Sans', 'Manrope', 'Space Grotesk', 'Work Sans', 'Outfit', 'Raleway', 'Oswald', 'Bebas Neue', 'Playfair Display', 'Lora', 'Merriweather', 'Crimson Pro', 'Literata', 'Source Serif 4', 'IBM Plex Mono', 'JetBrains Mono', 'Fira Code'];
export function googleFontsUrl(names: string[]): string {
  const families = [...new Set(names.filter(n => GOOGLE_FONTS.includes(n)))].sort();
  return families.length ? `https://fonts.googleapis.com/css2?${families.map(n => `family=${encodeURIComponent(n).replace(/%20/g, '+')}:wght@400;500;600;700`).join('&')}&display=swap` : '';
}
export const CARD_SELECTOR = '.bg-card,[class~="bg-card/50"],[class~="bg-card/70"],[class~="bg-card/90"],.card-gradient';
export const SIDEBAR_SELECTOR = '[data-sidebar="sidebar"],aside.app-sidebar,aside.bg-sidebar';

export function buildGradientCss(g: SkinGradient, opacity = 1): string {
  const alpha = Math.min(1, Math.max(0, opacity));
  const color = (hex: string) => {
    if (alpha === 1) return hex;
    const value = hex.replace(/^#/, '');
    const full = value.length === 3 ? value.split('').map(c => c + c).join('') : value;
    if (!/^[\da-f]{6}$/i.test(full)) return hex;
    return `rgba(${parseInt(full.slice(0, 2), 16)}, ${parseInt(full.slice(2, 4), 16)}, ${parseInt(full.slice(4, 6), 16)}, ${alpha})`;
  };
  return `linear-gradient(${g.angle}deg, ${color(g.from)}, ${color(g.to)})`;
}

export function surfaceProperties(extras: SkinExtras, token = 'card'): Record<string, string | number> {
  const opacity = Math.min(1, Math.max(0, extras.surfaceOpacity ?? 1));
  const blur = Math.max(0, extras.glassBlur ?? 0);
  const relief = Math.max(0, extras.relief ?? 0);
  const shadow = Math.max(0, extras.shadowIntensity ?? 1);
  return {
    backgroundColor: token === 'card' && extras.gradients?.card?.enabled ? 'transparent' : `hsl(var(--${token}) / ${opacity})`,
    ...(token === 'card' ? { backgroundImage: extras.gradients?.card?.enabled ? buildGradientCss(extras.gradients.card, opacity) : 'none' } : {}),
    backdropFilter: blur ? `blur(${blur}px)` : 'none',
    borderWidth: `${extras.borderWidth ?? 1}px`,
    borderRadius: `${extras.radius ?? 0.75}rem`,
    boxShadow: relief ? `0 ${relief}px 0 hsl(var(--border)), 0 ${relief + 4}px ${24 * shadow}px hsl(var(--foreground) / 0.12)` : `0 ${4 * shadow}px ${24 * shadow}px hsl(var(--foreground) / ${0.08 * shadow})`,
  };
}
export function skinSurfaceCss(extras: SkinExtras): string {
  // Radius-only skins must also reach the sidebar, whose rounded-lg/md
  // utilities otherwise keep their fixed radius independently of --radius.
  const sidebarRadius = typeof extras.radius === 'number'
    ? `${SIDEBAR_SELECTOR}{border-radius:${extras.radius}rem !important;}\n${SIDEBAR_SELECTOR.split(',').flatMap(selector => [ `${selector} nav a`, `${selector} button`, `${selector} > .rounded-lg`, `${selector} [data-sidebar="menu-button"]`, `${selector} [data-sidebar="menu-sub-button"]` ]).join(',')}{border-radius:${extras.radius}rem !important;}`
    : '';
  if (!['surfaceOpacity', 'glassBlur', 'borderWidth', 'relief'].some(k => k in extras)) return sidebarRadius;
  const rule = (token: string) => Object.entries(surfaceProperties(extras, token)).map(([k, v]) => `${k.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}:${v} !important`).join(';');
  return `${CARD_SELECTOR}{${rule('card')}}\n.bg-popover{${rule('popover')}}\n${SIDEBAR_SELECTOR}{${rule('sidebar-background')}}\nbutton.bg-primary{${rule('primary')}}\n${sidebarRadius}`;
}
