import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { type Skin } from '@/hooks/useSkin';
import { surfaceProperties } from '@/lib/skinStyles';

export default function SkinLivePreview({ skin, section, onSelect, background }: { skin: Skin; section: string; onSelect: (section: string) => void; background: string | null }) {
  const extras = skin.extras || {};
  const selected = (key: string) => section === key ? 'outline outline-2 outline-primary outline-offset-2' : '';
  const gradient = extras.gradients?.background;
  return <aside className="min-w-0 space-y-3" aria-label="Prévia da skin">
    <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Prévia ao vivo</h3><Badge variant="secondary">Exemplo ilustrativo</Badge></div>
    <p className="text-xs text-muted-foreground">Clique em uma área para abrir seus controles. As alterações também aparecem no aplicativo.</p>
    <div className="rounded-xl border border-border overflow-hidden p-4 space-y-4 min-h-[360px]" style={{ backgroundImage: background ? `linear-gradient(hsl(var(--background) / ${extras.backgroundOpacity ?? 0}),hsl(var(--background) / ${extras.backgroundOpacity ?? 0})),url("${background}")` : gradient?.enabled ? `linear-gradient(${gradient.angle}deg,${gradient.from},${gradient.to})` : 'linear-gradient(135deg,hsl(var(--primary) / 0.25),hsl(var(--background)) 50%,hsl(var(--accent) / 0.3))', backgroundSize: extras.backgroundSize || 'cover', backgroundPosition: extras.backgroundPosition || 'center' }}>
      <button className={`w-full text-left rounded-lg border border-sidebar-border p-3 text-sidebar-foreground ${selected('colors')}`} style={surfaceProperties(extras, 'sidebar-background') as CSSProperties} onClick={() => onSelect('colors')} aria-label="Editar cores do menu lateral">TM2 · Competições · Times</button>
      <button className={`text-left w-full ${selected('type')}`} onClick={() => onSelect('type')} aria-label="Editar tipografia"><h2 className="text-2xl font-semibold tracking-tight">Seu futebol, seu estilo.</h2><p className="text-sm text-muted-foreground mt-1">Uma identidade para cada competição.</p></button>
      <Card className={`p-4 space-y-4 ${selected('effects')}`} style={surfaceProperties(extras) as CSSProperties}>
        <button className="text-left w-full" onClick={() => onSelect('effects')} aria-label="Editar aparência dos cartões"><span className="text-xs text-muted-foreground">Campeonato de exemplo · Transparência: {Math.round((1 - (extras.cardOpacity ?? extras.surfaceOpacity ?? 1)) * 100)}%</span><span className="block text-lg font-semibold mt-1">Aurora 2 × 1 Horizonte</span></button>
        <div className="flex gap-2 flex-wrap"><Badge>Em andamento</Badge><Badge variant="secondary">Rodada 12</Badge><Badge variant="destructive">Cartão vermelho</Badge></div>
        <Input aria-label="Campo de exemplo" placeholder="Pesquisar um time…" />
        <div className="flex items-center justify-between gap-2"><Button onClick={() => onSelect('gradients')}>Simular partida</Button><Switch aria-label="Opção de exemplo" defaultChecked /></div>
      </Card>
      <div className="flex gap-2"><Button className="flex-1" variant="outline" onClick={() => onSelect('background')}>Editar fundo</Button><Button className="flex-1" variant="secondary" onClick={() => onSelect('effects')}>Bordas e relevo</Button></div>
    </div>
    <p className="text-xs text-muted-foreground">Editando: {{ styles: 'estilo inicial', colors: 'cores', effects: 'bordas e efeitos', type: 'tipografia', background: 'plano de fundo', gradients: 'gradientes' }[section]}</p>
  </aside>;
}
