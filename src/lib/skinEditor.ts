import { hexToHslToken, hslTokenToHex, resolveTokenValue, type Skin } from '@/hooks/useSkin';

export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const channels = hex.replace('#', '').match(/.{2}/g)?.map(c => parseInt(c, 16) / 255) || [0, 0, 0];
    const linear = channels.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
  };
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
export function readableText(background: string): string {
  return contrastRatio(background, '#000000') >= contrastRatio(background, '#ffffff') ? '#000000' : '#ffffff';
}
function mix(a: string, b: string, amount: number): string {
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - amount) + parseInt(b.slice(i, i + 2), 16) * amount).toString(16).padStart(2, '0')).join('');
}
/** Main colors also appear as text, so adjust their brightness to AA on the page. */
function accessibleColor(color: string, background: string): string {
  const endpoint = readableText(background);
  for (let i = 0; i <= 100; i++) {
    const candidate = hslTokenToHex(hexToHslToken(mix(color, endpoint, i / 100))!)!;
    if (contrastRatio(candidate, background) >= 4.5) return candidate;
  }
  return endpoint;
}
export function derivePalette(skin: Skin, changes: Partial<Record<'background' | 'primary' | 'accent', string>> = {}): Skin {
  const color = (key: string) => hslTokenToHex(resolveTokenValue(skin, key)) || '#000000';
  const normalized = (hex: string) => hslTokenToHex(hexToHslToken(hex)!)!;
  const bg = normalized(changes.background || color('background'));
  const fg = readableText(bg);
  const card = normalized(mix(bg, fg === '#ffffff' ? '#ffffff' : '#000000', .035));
  const item = normalized(mix(bg, fg === '#ffffff' ? '#ffffff' : '#000000', .07));
  const primary = accessibleColor(changes.primary || color('primary'), bg);
  const accent = accessibleColor(changes.accent || color('accent'), bg);
  const values: Record<string, string> = {
    background: bg, foreground: fg, card, 'card-foreground': readableText(card), popover: card, 'popover-foreground': readableText(card),
    muted: item, 'muted-foreground': readableText(item), secondary: item, 'secondary-foreground': readableText(item),
    border: mix(bg, fg, .25), input: mix(bg, fg, .25), primary, 'primary-foreground': readableText(primary),
    accent, 'accent-foreground': readableText(accent), ring: primary,
    'sidebar-background': card, 'sidebar-foreground': readableText(card), 'sidebar-primary': primary,
    'sidebar-primary-foreground': readableText(primary), 'sidebar-accent': item, 'sidebar-accent-foreground': readableText(item),
    'sidebar-border': mix(bg, fg, .25), 'sidebar-ring': primary,
  };
  return { ...skin, tokens: { ...skin.tokens, ...Object.fromEntries(Object.entries(values).map(([key, hex]) => [key, hexToHslToken(hex)!])) } };
}
export function contrastWarnings(skin: Skin): string[] {
  const color = (key: string) => hslTokenToHex(resolveTokenValue(skin, key));
  const pairs = [['foreground', 'background', 'Texto e fundo'], ['card-foreground', 'card', 'Texto dos cartões'],
    ['popover-foreground', 'popover', 'Texto dos menus'], ['primary-foreground', 'primary', 'Botões principais'],
    ['accent-foreground', 'accent', 'Destaques'], ['sidebar-foreground', 'sidebar-background', 'Menu lateral'],
    ['muted-foreground', 'muted', 'Texto discreto'], ['secondary-foreground', 'secondary', 'Itens internos']];
  const warnings = pairs.filter(([fg, bg]) => color(fg) && color(bg) && contrastRatio(color(fg)!, color(bg)!) < 4.5).map(([, , label]) => label);
  const bg = color('background')!;
  const opacity = skin.extras?.cardOpacity ?? skin.extras?.surfaceOpacity ?? 1;
  const card = color('card'), text = color('card-foreground');
  if (card && text && contrastRatio(text, mix(bg, card, opacity)) < 4.5) warnings.push('Cartões transparentes');
  for (const [target, g] of Object.entries(skin.extras?.gradients || {})) {
    if (!g?.enabled) continue;
    const textKey = target === 'button' || target === 'primary' ? 'primary-foreground' : target === 'sidebar' ? 'sidebar-foreground' : target === 'card' ? 'card-foreground' : target === 'background' ? 'foreground' : 'accent-foreground';
    const foreground = color(textKey);
    if (foreground && Array.from({ length: 21 }, (_, i) => mix(g.from, g.to, i / 20)).some(c => contrastRatio(foreground, target === 'card' ? mix(bg, c, opacity) : c) < 4.5)) warnings.push(`Gradiente de ${({button:'botões',primary:'botões',sidebar:'menu lateral',card:'cartões',background:'fundo',accent:'destaques'} as Record<string,string>)[target]}`);
  }
  return [...new Set(warnings)];
}
export function newSkinDraft(source: Skin): Skin {
  return { ...structuredClone(source), id: `custom-${crypto.randomUUID()}`, label: `${source.label} (cópia)`, builtin: false };
}
export interface DraftState { skin: Skin; history: Skin[] }
export function changeDraft(state: DraftState, skin: Skin): DraftState {
  return { skin, history: [...state.history, state.skin].slice(-50) };
}
export function undoDraft(state: DraftState): DraftState {
  return state.history.length ? { skin: state.history[state.history.length - 1], history: state.history.slice(0, -1) } : state;
}
