import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { applySkinToDocument, type Skin } from '@/hooks/useSkin';
import { loadImage } from '@/hooks/useSkinImageStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { PageHeader } from '@/components/PageHeader';

const teams = ['Aurora', 'Horizonte', 'Estrela', 'Atlântico'];
function ExampleScreens({ skin, miniature }: { skin: Skin; miniature?: boolean }) {
  return <div className="app-shell p-4 space-y-4 font-sans">
    <div data-sidebar="sidebar" className="rounded-lg border border-sidebar-border text-sidebar-foreground p-3 flex gap-3 items-center">
      {skin.logoUrl ? <img src={skin.logoUrl} alt="Logo da skin" className="h-8 max-w-24 object-contain" /> : <strong>TM2</strong>}
      <span className="text-xs">Competições · Times</span>
    </div>
    <PageHeader title={miniature ? 'Copa Aurora' : 'Seu futebol, seu estilo.'} description={miniature ? undefined : 'Dados ilustrativos · Nenhuma competição será alterada.'} />
    {miniature ? <Card className="p-3"><p className="font-semibold">Aurora 2 × 1 Horizonte</p><Button size="sm" className="mt-3">Simular partida</Button></Card> : <Tabs defaultValue="dashboard">
      <TabsList className="w-full flex flex-wrap h-auto"><TabsTrigger value="dashboard">Dashboard</TabsTrigger><TabsTrigger value="standings">Classificação</TabsTrigger><TabsTrigger value="match">Partida</TabsTrigger><TabsTrigger value="bracket">Chaveamento</TabsTrigger></TabsList>
      <TabsContent value="dashboard" className="space-y-4">
        <div className="grid grid-cols-2 gap-3">{[['Competições','3'],['Times','24']].map(([label, value]) => <Card key={label}><CardHeader className="p-4"><CardTitle className="text-sm">{label}</CardTitle></CardHeader><CardContent className="text-3xl font-bold">{value}</CardContent></Card>)}</div>
        <Card><CardHeader><CardTitle>Copa Aurora</CardTitle></CardHeader><CardContent className="space-y-4"><Badge>Em andamento</Badge><Input aria-label="Campo de exemplo" placeholder="Pesquisar um time…" /><div className="flex gap-2 flex-wrap"><Button>Simular partida</Button><Button variant="outline">Ver competição</Button></div></CardContent></Card>
      </TabsContent>
      <TabsContent value="standings"><Card className="p-2"><Table aria-label="Classificação de exemplo"><TableHeader><TableRow>{['Time','P','J','V','SG'].map(h => <TableHead key={h} className="px-2">{h}</TableHead>)}</TableRow></TableHeader><TableBody>{teams.map((team,i) => <TableRow key={team}><TableCell className="px-2">{i+1}. {team}</TableCell><TableCell>{12-i*3}</TableCell><TableCell>5</TableCell><TableCell>{4-i}</TableCell><TableCell>{6-i*2}</TableCell></TableRow>)}</TableBody></Table></Card></TabsContent>
      <TabsContent value="match"><Card><CardHeader><CardTitle className="text-center">Aurora 2 × 1 Horizonte</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-center text-muted-foreground">Rodada 5 · 90 minutos</p><div className="surface-item rounded-lg p-3 space-y-2"><p>23′ · Gol de Lucas · Aurora</p><p>51′ · Gol de André · Horizonte</p><p>78′ · Gol de Lucas · Aurora</p></div><div className="flex gap-2"><Badge>Finalizada</Badge><Badge variant="destructive">Cartão vermelho</Badge></div><Button className="w-full">Ver estatísticas</Button></CardContent></Card></TabsContent>
      <TabsContent value="bracket"><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"><div className="space-y-3">{['Aurora 2 × 0 Estrela', 'Horizonte 1 × 0 Atlântico'].map(m => <Card key={m} className="p-3 text-xs">{m}</Card>)}</div><span className="text-primary" aria-hidden="true">→</span><Card className="p-3 text-xs"><Badge className="mb-2">Final</Badge><p>Aurora × Horizonte</p><p className="text-muted-foreground mt-2">A definir</p></Card></div></TabsContent>
    </Tabs>}
  </div>;
}
/** Separate document, same stylesheet and engine as the saved app. */
export default function SkinLivePreview({ skin, miniature = false }: { skin: Skin; miniature?: boolean }) {
  const [frameDocument, setFrameDocument] = useState<Document | null>(null);
  useEffect(() => {
    if (!frameDocument) return;
    let cancelled = false;
    async function apply() {
      let resolved = skin;
      const bg = skin.extras?.backgroundImage;
      if (bg?.startsWith('idb:')) {
        const [, id, key] = bg.split(':');
        const image = await loadImage(id, key).catch(() => null);
        resolved = { ...skin, extras: { ...skin.extras, backgroundImage: image } };
      }
      if (!cancelled) applySkinToDocument(resolved, frameDocument!);
    }
    apply();
    return () => { cancelled = true; };
  }, [skin, frameDocument]);
  return <iframe title={miniature ? `Miniatura de ${skin.label}` : 'Prévia da skin'} className={`w-full rounded-xl border border-border ${miniature ? 'h-[230px] pointer-events-none' : 'h-[640px]'}`} tabIndex={miniature ? -1 : undefined} srcDoc="<!doctype html><html lang='pt-BR'><head><meta charset='UTF-8'></head><body><div id='preview-root'></div></body></html>" onLoad={e => {
    const doc = e.currentTarget.contentDocument;
    if (!doc) return;
    if (!doc.getElementById('preview-root')) {
      const root = doc.createElement('div'); root.id = 'preview-root'; doc.body.appendChild(root);
    }
    document.head.querySelectorAll('style,link[rel="stylesheet"]').forEach(node => {
      if (!(node as HTMLElement).id.startsWith('tm2-skin')) doc.head.appendChild(node.cloneNode(true));
    });
    setFrameDocument(doc);
  }}>
    {frameDocument && createPortal(<ExampleScreens skin={skin} miniature={miniature} />, frameDocument.getElementById('preview-root')!)}
  </iframe>;
}
