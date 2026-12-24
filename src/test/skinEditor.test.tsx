import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SkinSelector from '@/components/SkinSelector';
import { SkinProvider, useSkin, type Skin, exportSkinsJson, parseImportedSkins } from '@/hooks/useSkin';
import { googleFontsUrl, SKIN_STYLES, surfaceProperties } from '@/lib/skinStyles';
import { changeDraft, undoDraft, newSkinDraft, derivePalette, contrastRatio, contrastWarnings } from '@/lib/skinEditor';
import { hslTokenToHex, resolveTokenValue } from '@/hooks/useSkin';
vi.mock('@/hooks/useSkinImageStore', () => ({ saveImage: vi.fn(async () => {}), loadImage: vi.fn(async () => null), deleteImages: vi.fn(async () => {}) }));
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute('style'); });
function State() { const { activeSkin, skins } = useSkin(); return <><output data-testid="skin-state">{JSON.stringify(activeSkin)}</output><output data-testid="all-skins">{JSON.stringify(skins)}</output></>; }
function mount() { render(<SkinProvider><SkinSelector /><State /></SkinProvider>); }
function state() { return JSON.parse(screen.getByTestId('skin-state').textContent!); }
const legacy: Skin = { id:'custom-legacy', label:'Antiga', base:'dark', tokens:{ primary:'315 100% 60%' }, logoUrl:'data:image/png;base64,old', extras:{fontSans:'Inter',fontHeading:'Georgia',fontUrl:'https://example.com/font.css',uploadedFonts:[{name:'AntigaFonte',url:'data:font/woff2;base64,old',format:'woff2'}],backgroundImage:'idb:custom-legacy:backgroundImage',cardOpacity:.35,gradients:{primary:{enabled:true,from:'#112233',to:'#445566',angle:90}}} };
describe('Editor de skins — rascunhos', () => {
 it('não muda nem cria skin até salvar e descarta ao cancelar', () => {
  mount(); const original=state(); const stored=localStorage.getItem('tm2-skin-custom');
  fireEvent.click(screen.getByRole('button',{name:'Criar skin'}));
  fireEvent.click(screen.getByRole('button',{name:'Glassmorfismo Vidro fosco e desfoque'}));
  expect(state()).toEqual(original); expect(localStorage.getItem('tm2-skin-custom')).toBe(stored);
  fireEvent.click(screen.getByRole('button',{name:'Cancelar'}));
  expect(state()).toEqual(original); expect(screen.getByRole('button',{name:'Criar skin'})).toBeVisible();
 });
 it('salva uma vez, aplica o rascunho e persiste após remontar', async () => {
  mount(); fireEvent.click(screen.getByRole('button',{name:'Criar skin'}));
  fireEvent.click(screen.getByRole('button',{name:'Glassmorfismo Vidro fosco e desfoque'}));
  fireEvent.click(screen.getByRole('button',{name:'Salvar'}));
  await waitFor(() => expect(state().extras?.glassBlur).toBe(16));
  expect(state().extras.surfaceOpacity).toBe(.45); const id=state().id;
  cleanup(); mount(); expect(state().id).toBe(id); expect(state().extras.glassBlur).toBe(16);
 });
 it('desfaz somente o rascunho sem modificar a skin ativa', async () => {
  mount(); const original=state(); fireEvent.click(screen.getByRole('button',{name:'Criar skin'}));
  fireEvent.click(screen.getByRole('button',{name:'3D Profundidade e relevo'}));
  fireEvent.click(screen.getByRole('button',{name:'Desfazer'}));
  expect(state()).toEqual(original);
  fireEvent.click(screen.getByRole('button',{name:'Salvar'}));
  await waitFor(() => expect(state().label).toBe('Minha skin')); expect(state().extras?.relief).toBeUndefined();
 });
 it('abrir e salvar skins antigas mantém cores, fontes, imagem, logo e gradientes', async () => {
  localStorage.setItem('tm2-skin-custom',JSON.stringify([legacy])); mount();
  fireEvent.click(screen.getByRole('button',{name:'Editar Antiga'}));
  fireEvent.click(screen.getByRole('button',{name:'3 · Extras'}));
  expect(screen.getByText(/Fonte de títulos da skin antiga preservada/)).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Salvar'}));
  await waitFor(() => expect(state().id).toBe(legacy.id)); expect(state()).toEqual({...legacy,builtin:false});
  expect(parseImportedSkins(exportSkinsJson([legacy]))[0]).toEqual({...legacy,builtin:false});
 });
 it('erro ao guardar mantém o rascunho e a skin ativa intactos', async () => {
  mount(); const original=state(); fireEvent.click(screen.getByRole('button',{name:'Criar skin'}));
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(() => { throw new Error('quota'); });
  fireEvent.click(screen.getByRole('button',{name:'Salvar'}));
  await waitFor(() => expect(screen.getByRole('button',{name:'Salvar'})).toBeEnabled());
  expect(state()).toEqual(original); expect(screen.getByRole('region',{name:'Editor de skin'})).toBeVisible();
 });
 it('duplica e desfaz preservando os extras do original', () => {
  const copy=newSkinDraft(legacy); expect(copy.id).not.toBe(legacy.id); expect(copy.extras).toEqual(legacy.extras);
  const before={skin:copy,history:[]}; const after=changeDraft(before,{...copy,label:'Novo'});
  expect(undoDraft(after)).toEqual(before); expect(legacy.label).toBe('Antiga');
 });
});
describe('Contraste e efeitos', () => {
 it('deriva cores simples com contraste AA nos dois modos', () => {
  for (const base of ['light','dark'] as const) for (const background of ['#ffffff','#000000','#888888','#ff00aa','#003366']) {
    const skin=derivePalette({...legacy,base,extras:{}},{background,primary:'#bbbbbb',accent:'#ffcc00'});
    const hex=(key:string) => hslTokenToHex(resolveTokenValue(skin,key))!;
    for (const [fg,bg] of [['foreground','background'],['card-foreground','card'],['primary-foreground','primary'],['accent-foreground','accent'],['sidebar-foreground','sidebar-background']]) expect(contrastRatio(hex(fg),hex(bg))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(hex('primary'),hex('background'))).toBeGreaterThanOrEqual(4.5);
  }
 });
 it('avisa quando cores manuais ou gradientes têm baixo contraste', () => {
  expect(contrastWarnings({...legacy,tokens:{background:'0 0% 100%',foreground:'0 0% 95%'}})).toContain('Texto e fundo');
  const skin=derivePalette({...legacy,extras:{}},{background:'#ffffff'});
  skin.extras={gradients:{button:{enabled:true,from:'#ffffff',to:'#000000',angle:90}}};
  expect(contrastWarnings(skin)).toContain('Gradiente de botões');
 });
 it('solicita Google Fonts sem famílias duplicadas e preserva fontes importadas', () => {
  expect(googleFontsUrl(['Inter','Inter','Playfair Display'])).toBe('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@400;500;600;700&display=swap');
  expect(googleFontsUrl(['Minha fonte importada'])).toBe('');
 });
 it('limita opacidade e mantém estilos de vidro e flat distintos', () => {
  expect(surfaceProperties(SKIN_STYLES[0].extras).backdropFilter).toBe('none');
  expect(surfaceProperties(SKIN_STYLES[3].extras).backdropFilter).toBe('blur(16px)');
  expect(surfaceProperties({surfaceOpacity:2}).backgroundColor).toBe('hsl(var(--card) / 1)');
 });
});
