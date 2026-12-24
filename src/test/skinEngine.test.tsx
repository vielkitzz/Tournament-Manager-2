import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import AppSidebar from '@/components/AppSidebar';
import { SkinProvider, useSkin, resolveTokenValue, type Skin } from '@/hooks/useSkin';
import { ThemeProvider, useTheme } from '@/hooks/useTheme';
import { SKIN_DEFAULTS } from '@/lib/skinDefaults';
import { skinSurfaceVariables } from '@/lib/skinStyles';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null, signOut: vi.fn() }) }));
vi.mock('@/components/ExportDialog', () => ({ default: ({ trigger }: any) => trigger }));
vi.mock('@/components/ImportDialog', () => ({ default: ({ trigger }: any) => trigger }));
vi.mock('@/hooks/useSkinImageStore', () => ({ saveImage: vi.fn(async () => {}), loadImage: vi.fn(async () => null), deleteImages: vi.fn(async () => {}) }));

const legacy: Skin = {
  id: 'custom-legacy', label: 'Minha antiga', base: 'dark', tokens: { primary: '315 100% 60%', 'sidebar-background': '270 55% 7%' },
  logoUrl: 'data:image/svg+xml,test',
  extras: { fontSans: 'Inter', fontHeading: 'Georgia', cardOpacity: 0.6, gradients: { sidebar: { enabled: true, from: '#112233', to: '#445566', angle: 90 } }, glassBlur: 12 },
};
function Controls() {
  const { activeSkin, setActiveSkin } = useSkin();
  const { theme, toggleTheme } = useTheme();
  return <><output data-testid="mode">{theme}:{activeSkin.id}</output><button onClick={toggleTheme}>Alternar</button><button onClick={() => setActiveSkin('custom-legacy')}>Antiga</button></>;
}
function mount() {
  return render(<SkinProvider><ThemeProvider><MemoryRouter><AppSidebar /><Controls /></MemoryRouter></ThemeProvider></SkinProvider>);
}
beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute('style'); });
afterEach(cleanup);
describe('Motor de skins — Fase 1', () => {
  it('resolve padrões sem herdar a skin ativa, para os dois modos', () => {
    document.documentElement.style.setProperty('--primary', '99 99% 99%');
    for (const base of ['dark', 'light'] as const) {
      expect(resolveTokenValue({ ...legacy, base, tokens: {} }, 'primary')).toBe(SKIN_DEFAULTS[base].primary);
    }
    expect(resolveTokenValue(legacy, 'primary')).toBe('315 100% 60%');
  });
  it('aplica as regras do menu ao identificador real e mantém as fontes em variáveis', async () => {
    localStorage.setItem('tm2-skin-custom', JSON.stringify([legacy]));
    localStorage.setItem('tm2-skin-active', legacy.id);
    mount();
    expect(screen.getByRole('complementary', { name: 'Menu principal' })).toHaveAttribute('data-sidebar', 'sidebar');
    await waitFor(() => expect(document.getElementById('tm2-skin-extras-style')?.textContent).toContain('--surface-sidebar-image'));
    expect(document.getElementById('tm2-skin-extras-style')?.textContent).toContain('linear-gradient(90deg, #112233, #445566)');
    expect(document.documentElement.style.getPropertyValue('--sidebar-background')).toBe('270 55% 7%');
    expect(document.documentElement.style.getPropertyValue('--font-sans')).toContain('"Inter"');
    expect(document.documentElement.style.getPropertyValue('--font-heading')).toContain('"Georgia"');
  });
  it('alterna para padrões sem misturar tokens e preserva a skin antiga após remontar', async () => {
    localStorage.setItem('tm2-skin-custom', JSON.stringify([legacy]));
    localStorage.setItem('tm2-skin-active', legacy.id);
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Alternar' }));
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('light:default-light'));
    expect(document.documentElement.style.getPropertyValue('--primary')).toBe(SKIN_DEFAULTS.light.primary);
    expect(document.documentElement.style.getPropertyValue('--font-heading')).toBe(SKIN_DEFAULTS.light['font-heading']);
    expect(document.getElementById('tm2-skin-extras-style')?.textContent).not.toContain('linear-gradient(90deg');
    expect(localStorage.getItem('tm2-theme')).toBe('light');
    cleanup(); mount();
    expect(screen.getByTestId('mode')).toHaveTextContent('light:default-light');
    fireEvent.click(screen.getByRole('button', { name: 'Alternar' }));
    expect(screen.getByTestId('mode')).toHaveTextContent('dark:default-dark');
    fireEvent.click(screen.getByRole('button', { name: 'Antiga' }));
    expect(screen.getByTestId('mode')).toHaveTextContent('dark:custom-legacy');
    expect(JSON.parse(localStorage.getItem('tm2-skin-custom')!)).toEqual([legacy]);
  });
  it('preserva opacidade independente dos cartões e reinicia os efeitos ao trocar de skin', () => {
    const customized = skinSurfaceVariables({ cardOpacity: 0.2, surfaceOpacity: 0.8, glassBlur: 16, relief: 6,
      gradients: { card: { enabled: true, from: '#112233', to: '#445566', angle: 90 },
        primary: { enabled: true, from: '#abcdef', to: '#123456', angle: 45 } } });
    expect(customized['--surface-card-bg']).toBe('transparent');
    expect(customized['--surface-card-image']).toContain('20%');
    expect(customized['--surface-popover-bg']).toBe('hsl(var(--popover) / 0.8)');
    expect(customized['--surface-button-image']).toBe(customized['--surface-primary-image']);
    const defaults = skinSurfaceVariables({});
    expect(defaults['--surface-card-bg']).toBe('hsl(var(--card) / 1)');
    expect(defaults['--surface-blur']).toBe('none');
    expect(defaults['--surface-card-image']).toBe('none');
    expect(defaults['--surface-button-image']).toBe('none');
  });
  it('prioriza o gradiente específico dos botões sem afetar cartões e menu', () => {
    const variables = skinSurfaceVariables({ gradients: {
      button: { enabled: true, from: '#ff0000', to: '#0000ff', angle: 30 },
      primary: { enabled: true, from: '#000000', to: '#ffffff', angle: 90 },
    } });
    expect(variables['--surface-button-image']).toBe('linear-gradient(30deg, #ff0000, #0000ff)');
    expect(variables['--surface-primary-image']).toBe('linear-gradient(90deg, #000000, #ffffff)');
    expect(variables['--surface-sidebar-image']).toBe('none');
    expect(variables['--surface-card-image']).toBe('none');
  });
  it('respeita o modo antigo quando ainda não há seleção de skin', () => {
    localStorage.setItem('tm2-theme', 'light');
    mount();
    expect(screen.getByTestId('mode')).toHaveTextContent('light:default-light');
  });
});