import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SkinSelector from '@/components/SkinSelector';
import { SkinProvider, useSkin } from '@/hooks/useSkin';
import { googleFontsUrl, SKIN_STYLES, surfaceProperties } from '@/lib/skinStyles';
vi.mock('@/hooks/useSkinImageStore', () => ({ saveImage: vi.fn(async () => {}), loadImage: vi.fn(async () => null), deleteImages: vi.fn(async () => {}) }));
vi.mock('@/hooks/useCustomFonts', () => ({ useCustomFonts: () => ({ uploadFont: vi.fn(), deleteFont: vi.fn(), uploading: false }) }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
afterEach(cleanup);
beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute('style'); });
function State() { const { activeSkin } = useSkin(); return <output data-testid="skin-state">{JSON.stringify(activeSkin)}</output>; }
function mount() { render(<SkinProvider><SkinSelector /><State /></SkinProvider>); }
function state() { return JSON.parse(screen.getByTestId('skin-state').textContent!); }
describe('Editor de skins', () => {
 it('aplica estilos editáveis sem perder as cores existentes', () => {
  mount(); fireEvent.click(screen.getByRole('button',{name:'Criar skin'}));
  fireEvent.click(screen.getByRole('button',{name:'Glassmorfismo Vidro fosco e desfoque'}));
  expect(state().extras.glassBlur).toBe(16); expect(state().extras.surfaceOpacity).toBe(0.45);
  fireEvent.click(screen.getByRole('button',{name:'3D Profundidade e relevo'}));
  expect(state().extras.relief).toBe(6); expect(state().extras.glassBlur).toBe(0);
 });
 it('duplica todos os efeitos e restaura a skin inteira', () => {
  mount(); fireEvent.click(screen.getByRole('button',{name:'Criar skin'}));
  fireEvent.click(screen.getByRole('button',{name:'Editorial Tipografia e linhas marcantes'}));
  fireEvent.click(screen.getByRole('button',{name:'Concluir'}));
  const original = state();
  const card = screen.getByText('Minha skin').closest('.group')!;
  fireEvent.click([...card.querySelectorAll('button')].find(b => b.textContent === 'Duplicar')!);
  expect(state().id).not.toBe(original.id); expect(state().extras).toEqual(original.extras);
  vi.spyOn(window,'confirm').mockReturnValue(true);
  fireEvent.click(screen.getByRole('button',{name:'Restaurar skin'}));
  expect(state().tokens).toEqual({}); expect(state().extras).toEqual({});
 });
 it('preserva os ajustes depois de remontar o editor', () => {
  mount(); fireEvent.click(screen.getByRole('button',{name:'Criar skin'}));
  fireEvent.click(screen.getByRole('button',{name:'Transparência Superfícies leves'}));
  const id=state().id; cleanup(); mount();
  expect(state().id).toBe(id); expect(state().extras.surfaceOpacity).toBe(0.65);
 });
 it('solicita corpo e títulos ao Google Fonts sem famílias duplicadas', () => {
  expect(googleFontsUrl(['Inter','Inter','Playfair Display'])).toBe('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@400;500;600;700&display=swap');
  expect(googleFontsUrl(['Minha fonte importada'])).toBe('');
 });
 it('estilos flat e vidro têm efeitos distintos e opacidade limitada', () => {
  expect(surfaceProperties(SKIN_STYLES[0].extras).backdropFilter).toBe('none');
  expect(surfaceProperties(SKIN_STYLES[3].extras).backdropFilter).toBe('blur(16px)');
  expect(surfaceProperties({surfaceOpacity:2}).backgroundColor).toBe('hsl(var(--card) / 1)');
 });
});
