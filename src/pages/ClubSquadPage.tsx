import { PageHeader } from "@/components/PageHeader";
import { PageContainer } from "@/components/PageContainer";
import { useMemo, useRef, useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useTournamentStore } from "@/store/tournamentStore";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  ArrowLeft,
  PlusCircle,
  Pencil,
  Trash2,
  Download,
  Upload,
  Calendar,
  Plus,
  Link2,
  LinkIcon,
  Unlink,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import TeamLogo from "@/components/TeamLogo";
import CountryFlag from "@/components/CountryFlag";
import PageTransition from "@/components/PageTransition";
import { toast } from "sonner";
import { Player } from "@/types/tournament";
import PlayerStars from "@/components/PlayerStars";
import { SKILL_DEFAULT, clampSkill } from "@/lib/playerSkill";
import { supabase } from "@/integrations/supabase/client";
import { clearLineupCache } from "@/lib/solaraLineups";
import { playersFromJson } from "@/lib/squadGenerator";
import GenerateSquadDialog from "@/components/squad/GenerateSquadDialog";
import SquadEvolutionDialog from "@/components/squad/SquadEvolutionDialog";
import RichText from "@/components/RichText";

const MAX_PLAYERS = 30;

// Pesos baseados nas siglas do SolaraHub para ordenação tática
const POSITION_WEIGHTS: Record<string, number> = {
  GOL: 1,
  LD: 2,
  ZAG: 3,
  LE: 4,
  VOL: 5,
  MC: 6,
  MEI: 7,
  PD: 8,
  PE: 9,
  SA: 10,
  ATA: 11,
};

// Tradutor para exibir nomes amigáveis na tabela
const POSITION_DISPLAY: Record<string, string> = {
  GOL: "Goleiro",
  LD: "Lateral Direito",
  ZAG: "Zagueiro",
  LE: "Lateral Esquerdo",
  VOL: "Volante",
  MC: "Meio-Campo",
  MEI: "Meia Atacante",
  PD: "Ponta Direita",
  PE: "Ponta Esquerda",
  SA: "Segundo Atacante",
  ATA: "Centroavante",
};

const ALL_YEARS_VALUE = "__all__";
const NO_YEAR_VALUE = "__none__";

// ---------------------------------------------------------------------------
// SolaraHub Sync Hook
// ---------------------------------------------------------------------------
function useSolaraSync(tm2TeamId: string | undefined) {
  const [currentLink, setCurrentLink] = useState<{
    solarahub_club_id: string;
    solarahub_club_name: string;
    sync_enabled: boolean;
  } | null>(null);
  const [loadingLink, setLoadingLink] = useState(true);

  useEffect(() => {
    if (!tm2TeamId) return;

    (supabase as any)
      .from("club_sync_links")
      .select("solarahub_club_id, solarahub_club_name, sync_enabled")
      .eq("tm2_team_id", tm2TeamId)
      .maybeSingle()
      .then(({ data }: any) => {
        setCurrentLink(data ?? null);
        setLoadingLink(false);
      });
  }, [tm2TeamId]);

  return { currentLink, setCurrentLink, loadingLink };
}

// ---------------------------------------------------------------------------
// SolaraHub Link Button + Dialog
// ---------------------------------------------------------------------------
interface SolaraSyncButtonProps {
  tm2TeamId: string;
}

function SolaraSyncButton({ tm2TeamId }: SolaraSyncButtonProps) {
  const { currentLink, setCurrentLink, loadingLink } = useSolaraSync(tm2TeamId);
  const [open, setOpen] = useState(false);
  const [solaraClubId, setSolaraClubId] = useState("");
  const [solaraClubName, setSolaraClubName] = useState("");
  const [linking, setLinking] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [showUnlinkConfirm, setShowUnlinkConfirm] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const initialize = useTournamentStore((s) => s.initialize);

  async function handleRefresh() {
    if (!currentLink || refreshing) return;
    setRefreshing(true);
    try {
      const { data: importData, error: importError } = await (supabase as any).functions.invoke(
        "import-solarahub-squad",
        {
          body: {
            teamId: tm2TeamId,
            solarahub_club_id: currentLink.solarahub_club_id,
          },
        },
      );
      if (importError || (importData && importData.error)) {
        toast.error("Falha ao sincronizar elenco com o SolaraHub.");
        console.error(importError || importData?.error);
      } else {
        await (supabase as any)
          .from("club_sync_links")
          .update({ last_synced_at: new Date().toISOString() })
          .eq("tm2_team_id", tm2TeamId);
        clearLineupCache(tm2TeamId);
        const { data: { user } } = await supabase.auth.getUser();
        await initialize(user?.id ?? null);
        toast.success(`Elenco sincronizado (${importData?.imported ?? 0} jogadores).`);
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function handleLink() {
    let finalId = solaraClubId.trim();
    if (finalId.includes("/")) {
      finalId = finalId.split("/").pop() || finalId;
    }

    if (!finalId) return;
    setLinking(true);

    const { error } = await (supabase as any).from("club_sync_links").upsert(
      {
        tm2_team_id: tm2TeamId,
        solarahub_club_id: finalId,
        solarahub_club_name: solaraClubName.trim() || finalId,
        sync_enabled: true,
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "tm2_team_id" },
    );

    if (error) {
      toast.error("Erro ao vincular: " + error.message);
      setLinking(false);
      return;
    }

    toast.info("Vínculo criado! Puxando elenco do SolaraHub...");

    const { data: importData, error: importError } = await (supabase as any).functions.invoke(
      "import-solarahub-squad",
      {
        body: {
          teamId: tm2TeamId, // <-- Mude de tm2_team_id para teamId
          solarahub_club_id: finalId,
        },
      },
    );

    setLinking(false);

    if (importError || (importData && importData.error)) {
      toast.error("Vínculo ativo, mas falha ao importar elenco inicial.");
      console.error(importError || importData?.error);
    } else {
      toast.success(`${importData?.imported || 0} jogadores importados com sucesso!`);
    }

    setCurrentLink({
      solarahub_club_id: finalId,
      solarahub_club_name: solaraClubName.trim() || finalId,
      sync_enabled: true,
    });

    setTimeout(() => window.location.reload(), 2000);

    setOpen(false);
  }

  async function handleUnlink() {
    setUnlinking(true);
    const { error } = await (supabase as any).from("club_sync_links").delete().eq("tm2_team_id", tm2TeamId);
    setUnlinking(false);
    if (error) {
      toast.error("Erro ao desvincular: " + error.message);
      return;
    }
    setCurrentLink(null);
    setShowUnlinkConfirm(false);
    toast.success("Vínculo com SolaraHub removido.");
  }

  if (loadingLink) return null;

  if (currentLink) {
    return (
      <>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-success/10 border border-success/30 text-sm">
          <Link2 className="w-3.5 h-3.5 text-success" />
          <span className="text-success dark:text-success font-medium">{currentLink.solarahub_club_name}</span>
          <Button variant="plain" size="plain"
            onClick={handleRefresh}
            disabled={refreshing}
            className="ml-1 text-muted-foreground hover:text-primary transition-colors disabled:opacity-50"
            title="Atualizar sincronização"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
          <Button variant="plain" size="plain"
            onClick={() => setShowUnlinkConfirm(true)}
            className="ml-1 text-muted-foreground hover:text-destructive transition-colors"
            title="Desvincular"
          >
            <Unlink className="w-3.5 h-3.5" />
          </Button>
        </div>

        <Dialog open={showUnlinkConfirm} onOpenChange={setShowUnlinkConfirm}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Desvincular do SolaraHub?</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground py-2">
              O elenco deixará de ser sincronizado automaticamente. Os jogadores já importados não serão removidos.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowUnlinkConfirm(false)}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleUnlink} disabled={unlinking}>
                {unlinking ? "Removendo..." : "Desvincular"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2 h-9 border-dashed border-primary text-primary hover:bg-primary dark:hover:bg-primary"
        onClick={() => setOpen(true)}
      >
        <LinkIcon className="w-3.5 h-3.5" />
        Vincular SolaraHub
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-primary" />
              Vincular ao SolaraHub
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">ID do clube no SolaraHub</label>
              <Input
                className="font-mono text-sm"
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={solaraClubId}
                onChange={(e) => setSolaraClubId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Nome do clube (para exibição)</label>
              <Input
                className="text-sm"
                placeholder="ex: Flamengo"
                value={solaraClubName}
                onChange={(e) => setSolaraClubName(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleLink} disabled={!solaraClubId.trim() || linking} className="gap-2">
              <Link2 className="w-3.5 h-3.5" />
              {linking ? "Vinculando..." : "Vincular"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function ClubSquadPage() {
  const { teamId } = useParams<{ teamId: string }>();
  const navigate = useNavigate();
  const { teams, players, removePlayer, addPlayer, addPlayers, updatePlayer, updateTeam } = useTournamentStore();
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [showEvolutionDialog, setShowEvolutionDialog] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const team = useMemo(() => teams.find((t) => t.id === teamId), [teams, teamId]);

  // Sincronização em tempo real com SolaraHub agora é global (ver StoreInitializer).
  // Esta página apenas reage automaticamente às alterações no store Zustand.

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    players
      .filter((p) => p.teamId === teamId)
      .forEach((p) => {
        if (p.seasonYear != null) years.add(p.seasonYear);
      });
    return Array.from(years).sort((a, b) => b - a);
  }, [players, teamId]);

  const hasPlayersWithoutYear = useMemo(() => {
    return players.some((p) => p.teamId === teamId && p.seasonYear == null);
  }, [players, teamId]);

  const [selectedYear, setSelectedYear] = useState<string>(ALL_YEARS_VALUE);
  const [showCreateYearDialog, setShowCreateYearDialog] = useState(false);
  const [newYearValue, setNewYearValue] = useState<string>(String(new Date().getFullYear()));
  const [showDeleteYearConfirm, setShowDeleteYearConfirm] = useState(false);
  const [showRenameYearDialog, setShowRenameYearDialog] = useState(false);
  const [renameYearValue, setRenameYearValue] = useState<string>("");

  const squad = useMemo(() => {
    return players
      .filter((p) => {
        if (p.teamId !== teamId) return false;
        if (selectedYear === ALL_YEARS_VALUE) return true;
        if (selectedYear === NO_YEAR_VALUE) return p.seasonYear == null;
        return p.seasonYear === parseInt(selectedYear);
      })
      .sort((a, b) => {
        const weightA = POSITION_WEIGHTS[a.position || ""] || 99;
        const weightB = POSITION_WEIGHTS[b.position || ""] || 99;
        if (weightA !== weightB) return weightA - weightB;
        return (b.skill || 0) - (a.skill || 0); // Desempate por qualidade
      });
  }, [players, teamId, selectedYear]);

  const squadShirtNumbers = useMemo(
    () => squad.map((p) => p.shirtNumber).filter((n): n is number => n != null),
    [squad],
  );

  const handleDelete = async (id: string, name: string) => {
    await removePlayer(id);
    toast.success(`${name} removido do elenco`);
  };

  const activeSeasonYear = isNaN(parseInt(selectedYear)) ? undefined : parseInt(selectedYear);

  const handleExportSquad = () => {
    if (squad.length === 0) return toast.error("Elenco vazio");
    const exportData = {
      _type: "squad",
      teamName: team?.name,
      seasonYear: activeSeasonYear,
      players: squad.map(({ id, ...p }) => ({ ...p })),
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `elenco-${team?.name.toLowerCase()}.json`;
    a.click();
    toast.success("Exportado!");
  };

  const handleImportSquad = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !teamId) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string);
        const toImport = playersFromJson(data, {
          teamId,
          seasonYear: activeSeasonYear,
          usedShirtNumbers: squadShirtNumbers,
          limit: Math.max(0, MAX_PLAYERS - squad.length),
        });
        if (toImport.length === 0) return toast.error("Nenhum jogador válido encontrado");
        await addPlayers(toImport);
        toast.success(`${toImport.length} jogadores importados`);
      } catch {
        toast.error("Erro na importação");
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsText(file);
  };


  const handleCreateYear = () => {
    const yr = parseInt(newYearValue);
    if (availableYears.includes(yr)) return toast.error("Ano já existe");
    setShowCreateYearDialog(false);
    setSelectedYear(String(yr));
  };

  const handleDeleteYear = async () => {
    const toRemove = players.filter((p) => p.teamId === teamId && p.seasonYear === activeSeasonYear);
    for (const p of toRemove) await removePlayer(p.id);
    setShowDeleteYearConfirm(false);
    setSelectedYear(ALL_YEARS_VALUE);
  };

  const handleRenameYear = async () => {
    const newYr = parseInt(renameYearValue);
    const toUpdate = players.filter((p) => p.teamId === teamId && p.seasonYear === activeSeasonYear);
    for (const p of toUpdate) await updatePlayer(p.id, { seasonYear: newYr });
    setShowRenameYearDialog(false);
    setSelectedYear(String(newYr));
  };

  if (!team)
    return (
      <PageTransition>
        <div className="p-8">Clube não encontrado.</div>
      </PageTransition>
    );

  const isSpecificYear = selectedYear !== ALL_YEARS_VALUE && selectedYear !== NO_YEAR_VALUE;

  return (
    <PageTransition>
      <PageContainer width="larga" className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate("/squads")}>
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <TeamLogo src={team.logo} alt={team.name} size={40} />
            <div>
              <PageHeader title={<>{team.name}</>} description={<>{squad.length} jogadores</>} />
              
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {teamId && <SolaraSyncButton tm2TeamId={teamId} />}
            <div className="flex items-center gap-1">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="w-[140px] h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_YEARS_VALUE}>Todos os anos</SelectItem>
                  {hasPlayersWithoutYear && <SelectItem value={NO_YEAR_VALUE}>Sem ano</SelectItem>}
                  {availableYears.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => setShowCreateYearDialog(true)}>
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            {isSpecificYear && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRenameYearValue(selectedYear);
                    setShowRenameYearDialog(true);
                  }}
                >
                  <Pencil className="w-3.5 h-3.5 mr-1" />
                  Editar Ano
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setShowDeleteYearConfirm(true)}
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  Excluir Ano
                </Button>
              </>
            )}
            {squad.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => setShowEvolutionDialog(true)}>
                <TrendingUp className="w-4 h-4 mr-1" />
                Rate e idade
              </Button>
            )}
            {squad.length < MAX_PLAYERS && (
              <Button variant="outline" size="sm" onClick={() => setShowGenerateDialog(true)}>
                <Sparkles className="w-4 h-4 mr-1" />
                Gerar elenco
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={handleExportSquad}>
              <Download className="w-4 h-4 mr-1" />
              Exportar
            </Button>
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="w-4 h-4 mr-1" />
              Importar
            </Button>
            <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImportSquad} />
            {isSpecificYear && squad.length < MAX_PLAYERS && (
              <Link to={`/squads/team/${teamId}/create?year=${activeSeasonYear}`}>
                <Button>
                  <PlusCircle className="w-4 h-4 mr-1" />
                  Adicionar
                </Button>
              </Link>
            )}
          </div>
        </div>

        {squad.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">Elenco vazio</div>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead>Nacionalidade</TableHead>
                  <TableHead>Posição</TableHead>
                  <TableHead>Idade</TableHead>
                  <TableHead>Qualidade</TableHead>
                  <TableHead className="w-20 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {squad.map((player) => (
                  <TableRow key={player.id}>
                    <TableCell className="font-medium">{player.shirtNumber ?? "—"}</TableCell>
                    <TableCell className="font-medium"><RichText>{player.name}</RichText></TableCell>
                    <TableCell>
                      {player.nationality ? (
                        <span className="flex items-center gap-1.5">
                          <CountryFlag country={player.nationality} size={24} />
                          {player.nationality}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {POSITION_DISPLAY[player.position || ""] || player.position || "—"}
                    </TableCell>
                    <TableCell>{player.age ?? "—"}</TableCell>
                    <TableCell>
                      <PlayerStars skill={player.skill} teamRate={team.rate} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link to={`/squads/${player.id}/edit`}>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() => handleDelete(player.id, player.name)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </PageContainer>

      <Dialog open={showCreateYearDialog} onOpenChange={setShowCreateYearDialog}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Novo Ano</DialogTitle>
          </DialogHeader>
          <Input type="number" value={newYearValue} onChange={(e) => setNewYearValue(e.target.value)} />
          <DialogFooter>
            <Button onClick={handleCreateYear}>Criar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showRenameYearDialog} onOpenChange={setShowRenameYearDialog}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Editar Ano</DialogTitle>
          </DialogHeader>
          <Input type="number" value={renameYearValue} onChange={(e) => setRenameYearValue(e.target.value)} />
          <DialogFooter>
            <Button onClick={handleRenameYear}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteYearConfirm} onOpenChange={setShowDeleteYearConfirm}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Excluir Ano?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Esta ação removerá todos os jogadores deste ano.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteYearConfirm(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteYear}>
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <SquadEvolutionDialog
        open={showEvolutionDialog}
        onOpenChange={setShowEvolutionDialog}
        squad={squad}
        teamRate={team.rate ?? 5}
        onApply={async (changes, newRate) => {
          for (const c of changes) {
            await updatePlayer(c.player.id, {
              skill: c.newSkill,
              ...(c.newAge != null ? { age: c.newAge } : {}),
            });
          }
          if (newRate != null && teamId) await updateTeam(teamId, { rate: newRate });
          toast.success(`${changes.length} jogadores atualizados`);
        }}
      />
      {teamId && (
        <GenerateSquadDialog
          open={showGenerateDialog}
          onOpenChange={setShowGenerateDialog}
          teamId={teamId}
          teamRate={team.rate}
          seasonYear={activeSeasonYear}
          existingCount={squad.length}
          usedShirtNumbers={squadShirtNumbers}
          onConfirm={async (generated) => {
            const created = await addPlayers(generated);
            toast.success(`${created} jogadores criados`);
          }}
        />
      )}
    </PageTransition>
  );
}
