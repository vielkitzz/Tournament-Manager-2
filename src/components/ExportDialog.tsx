import { useState } from "react";
import { Download, Shield, Trophy, Folder, ChevronDown, ChevronRight, Users } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useTournamentStore } from "@/store/tournamentStore";
import { toast } from "sonner";
import { buildSquadsBackup, countBackupPlayers } from "@/lib/squadBackup";

interface Props {
  trigger: React.ReactNode;
}

export default function ExportDialog({ trigger }: Props) {
  const { teams, tournaments, folders, tournamentFolders, teamHistories, players } = useTournamentStore();
  const [open, setOpen] = useState(false);

  // Selection state
  const [selectedTeamIds, setSelectedTeamIds] = useState<Set<string>>(new Set());
  const [selectedFolderIds, setSelectedFolderIds] = useState<Set<string>>(new Set());
  const [selectedTournamentIds, setSelectedTournamentIds] = useState<Set<string>>(new Set());
  const [exportWithFolders, setExportWithFolders] = useState(true);
  const [includeSquads, setIncludeSquads] = useState(true);

  // Expand/collapse sections
  const [teamsExpanded, setTeamsExpanded] = useState(false);
  const [tournamentsExpanded, setTournamentsExpanded] = useState(false);

  const toggleTeam = (id: string) => {
    setSelectedTeamIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleFolder = (folderId: string) => {
    const folderTeams = teams.filter((t) => t.folderId === folderId);
    setSelectedFolderIds((prev) => {
      const next = new Set(prev);
      next.has(folderId) ? next.delete(folderId) : next.add(folderId);
      return next;
    });
    setSelectedTeamIds((prev) => {
      const next = new Set(prev);
      const allSelected = folderTeams.every((t) => prev.has(t.id));
      folderTeams.forEach((t) => {
        allSelected ? next.delete(t.id) : next.add(t.id);
      });
      return next;
    });
  };

  const selectAllTeams = () => {
    if (selectedTeamIds.size === teams.length) {
      setSelectedTeamIds(new Set());
      setSelectedFolderIds(new Set());
    } else {
      setSelectedTeamIds(new Set(teams.map((t) => t.id)));
      setSelectedFolderIds(new Set(folders.map((f) => f.id)));
    }
  };

  const toggleTournament = (id: string) => {
    setSelectedTournamentIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectAllTournaments = () => {
    if (selectedTournamentIds.size === tournaments.length) {
      setSelectedTournamentIds(new Set());
    } else {
      setSelectedTournamentIds(new Set(tournaments.map((t) => t.id)));
    }
  };

  const buildExportData = (selTeamIds: Set<string>, selTournamentIds: Set<string>, withFolders: boolean) => {
    const data: any = {};
    const selTeams = teams.filter((t) => selTeamIds.has(t.id));
    const selTournaments = tournaments.filter((t) => selTournamentIds.has(t.id));

    if (selTeams.length > 0) {
      data.teams = selTeams.map(({ id, ...t }) => ({ ...t, _originalId: id }));
      // Include team histories for selected teams
      const histories = teamHistories.filter((h) => selTeamIds.has(h.teamId));
      if (histories.length > 0) {
        data.teamHistories = histories;
      }
      if (withFolders) {
        const usedFolderIds = new Set(selTeams.map((t) => t.folderId).filter(Boolean));
        const relevantFolders = folders.filter((f) => usedFolderIds.has(f.id));
        if (relevantFolders.length > 0) {
          data.folders = relevantFolders.map(({ id, ...f }) => ({ ...f, _originalId: id }));
        }
      }
    }
    if (selTournaments.length > 0) {
      data.tournaments = selTournaments.map(({ id, ...t }) => ({ ...t, _originalId: id }));
      if (withFolders) {
        const usedIds = new Set(selTournaments.map((t) => t.folderId).filter(Boolean));
        const relevant = tournamentFolders.filter((f) => usedIds.has(f.id));
        if (relevant.length > 0) {
          data.tournamentFolders = relevant.map(({ id, ...f }) => ({ ...f, _originalId: id }));
        }
      }
    }
    if (includeSquads && selTeams.length > 0) {
      const backup = buildSquadsBackup(selTeams, players);
      if (backup.squads.length > 0) data.squads = backup.squads;
    }

    data._exportedAt = new Date().toISOString();
    data._version = 1;
    return data;
  };

  const downloadJson = (data: any, suffix: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tm2-${suffix}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const allSquads = buildSquadsBackup(teams, players);
  const totalSquadPlayers = countBackupPlayers(allSquads);

  const handleExportSquads = () => {
    const selTeams = selectedTeamIds.size > 0 ? teams.filter((t) => selectedTeamIds.has(t.id)) : teams;
    const backup = buildSquadsBackup(selTeams, players);
    if (backup.squads.length === 0) {
      toast.error("Nenhum elenco para exportar");
      return;
    }
    downloadJson(
      { ...backup, _exportedAt: new Date().toISOString() },
      "elencos"
    );
    toast.success(`${countBackupPlayers(backup)} jogador(es) exportado(s)`);
    setOpen(false);
  };

  const handleExportSelected = () => {
    if (selectedTeamIds.size === 0 && selectedTournamentIds.size === 0) {
      toast.error("Selecione pelo menos um item para exportar");
      return;
    }
    const data = buildExportData(selectedTeamIds, selectedTournamentIds, exportWithFolders);
    downloadJson(data, "export");
    toast.success("Exportação concluída!");
    setOpen(false);
  };

  const handleExportAll = () => {
    const allTeamIds = new Set(teams.map((t) => t.id));
    const allTournamentIds = new Set(tournaments.map((t) => t.id));
    const data = buildExportData(allTeamIds, allTournamentIds, true);
    downloadJson(data, "todos");
    toast.success("Tudo exportado!");
    setOpen(false);
  };

  // Group teams by folder for display
  const teamsByFolder = new Map<string, typeof teams>();
  const unfolderedTeams: typeof teams = [];
  teams.forEach((t) => {
    if (t.folderId) {
      const list = teamsByFolder.get(t.folderId) || [];
      list.push(t);
      teamsByFolder.set(t.folderId, list);
    } else {
      unfolderedTeams.push(t);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">Exportar</DialogTitle>
          <DialogDescription>Selecione o que deseja exportar</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Teams Section */}
          <div className="space-y-2">
            <Button variant="plain" size="plain"
              onClick={() => setTeamsExpanded(!teamsExpanded)}
              className="flex items-center gap-2 w-full text-left"
            >
              {teamsExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
              <Shield className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold">Times ({teams.length})</span>
              {teamHistories.length > 0 && (
                <span className="text-[10px] text-muted-foreground">+{teamHistories.length} versões históricas</span>
              )}
              <Button variant="plain" size="plain"
                onClick={(e) => { e.stopPropagation(); selectAllTeams(); }}
                className="ml-auto text-[11px] text-primary hover:underline"
              >
                {selectedTeamIds.size === teams.length ? "Desmarcar todos" : "Selecionar todos"}
              </Button>
            </Button>

            {teamsExpanded && (
              <div className="ml-6 space-y-1 max-h-48 overflow-y-auto pr-1">
                {folders.map((folder) => {
                  const folderTeams = teamsByFolder.get(folder.id) || [];
                  if (folderTeams.length === 0) return null;
                  const allInFolderSelected = folderTeams.every((t) => selectedTeamIds.has(t.id));
                  return (
                    <div key={folder.id} className="space-y-0.5">
                      <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-secondary/50 cursor-pointer">
                        <Checkbox checked={allInFolderSelected} onCheckedChange={() => toggleFolder(folder.id)} />
                        <Folder className="w-3.5 h-3.5 text-primary" />
                        <span className="text-xs font-medium">{folder.name} ({folderTeams.length})</span>
                      </label>
                      <div className="ml-6 space-y-0.5">
                        {folderTeams.map((team) => (
                          <label key={team.id} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-secondary/50 cursor-pointer">
                            <Checkbox checked={selectedTeamIds.has(team.id)} onCheckedChange={() => toggleTeam(team.id)} />
                            <span className="text-xs truncate">{team.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
                {unfolderedTeams.map((team) => (
                  <label key={team.id} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-secondary/50 cursor-pointer">
                    <Checkbox checked={selectedTeamIds.has(team.id)} onCheckedChange={() => toggleTeam(team.id)} />
                    <span className="text-xs truncate">{team.name}</span>
                  </label>
                ))}
              </div>
            )}

            {selectedTeamIds.size > 0 && (
              <label className="flex items-center gap-2 ml-6 px-2 py-1 cursor-pointer">
                <Checkbox checked={exportWithFolders} onCheckedChange={(v) => setExportWithFolders(!!v)} />
                <span className="text-xs text-muted-foreground">Exportar com pastas</span>
              </label>
            )}
          </div>

          {/* Tournaments Section */}
          <div className="space-y-2">
            <Button variant="plain" size="plain"
              onClick={() => setTournamentsExpanded(!tournamentsExpanded)}
              className="flex items-center gap-2 w-full text-left"
            >
              {tournamentsExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
              <Trophy className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold">Competições ({tournaments.length})</span>
              <Button variant="plain" size="plain"
                onClick={(e) => { e.stopPropagation(); selectAllTournaments(); }}
                className="ml-auto text-[11px] text-primary hover:underline"
              >
                {selectedTournamentIds.size === tournaments.length ? "Desmarcar todas" : "Selecionar todas"}
              </Button>
            </Button>

            {tournamentsExpanded && (
              <div className="ml-6 space-y-0.5 max-h-48 overflow-y-auto pr-1">
                {tournaments.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-secondary/50 cursor-pointer">
                    <Checkbox checked={selectedTournamentIds.has(t.id)} onCheckedChange={() => toggleTournament(t.id)} />
                    <span className="text-xs truncate">{t.name} ({t.year})</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Squads Section */}
          <div className="space-y-2 pt-2 border-t border-border">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold">Elencos ({totalSquadPlayers} jogadores)</span>
            </div>
            <label className="flex items-center gap-2 px-2 py-1 cursor-pointer">
              <Checkbox checked={includeSquads} onCheckedChange={(v) => setIncludeSquads(!!v)} />
              <span className="text-xs text-muted-foreground">Incluir elencos dos times exportados</span>
            </label>
            <Button
              variant="outline"
              onClick={handleExportSquads}
              disabled={totalSquadPlayers === 0}
              className="w-full gap-2"
            >
              <Users className="w-4 h-4" />
              Exportar apenas elencos
            </Button>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col gap-2 pt-2 border-t border-border">
            <Button
              onClick={handleExportSelected}
              disabled={selectedTeamIds.size === 0 && selectedTournamentIds.size === 0}
              className="gap-2"
            >
              <Download className="w-4 h-4" />
              Exportar selecionados ({selectedTeamIds.size + selectedTournamentIds.size})
            </Button>
            <Button
              variant="outline"
              onClick={handleExportAll}
              disabled={teams.length === 0 && tournaments.length === 0}
              className="gap-2"
            >
              <Download className="w-4 h-4" />
              Exportar tudo
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
