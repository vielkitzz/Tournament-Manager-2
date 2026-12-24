import { MotionButton } from "@/components/MotionButton";
import { PageHeader } from "@/components/PageHeader";
import { PageContainer } from "@/components/PageContainer";
import { Button } from "@/components/ui/button";
import { useState, useCallback, DragEvent, useMemo, memo, useEffect, useDeferredValue } from "react";
import { motion } from "framer-motion";
import FolderBreadcrumb from "@/components/FolderBreadcrumb";
import {
  Shield,
  Plus,
  Pencil,
  Trash2,
  Copy,
  Search,
  FolderPlus,
  Folder,
  FolderOpen,
  ChevronRight,
  GripVertical,
  FolderInput,
  ArrowUp,
  ArrowDown,
  ChevronsDownUp,
  CheckSquare,
  X,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useNavigate } from "react-router-dom";
import { useTournamentStore } from "@/store/tournamentStore";
import { toast } from "sonner";
import { Team, TeamFolder } from "@/types/tournament";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

// 1. Otimização com memo() no TeamCard
const TeamCard = memo(function TeamCard({
  team,
  onEdit,
  onDuplicate,
  onDelete,
  folders,
  onMoveToFolder,
  selectionMode = false,
  selected = false,
  onToggleSelect,
}: {
  team: Team;
  onEdit: () => void;
  onDuplicate: (e: React.MouseEvent) => void;
  onDelete: () => void;
  folders: TeamFolder[];
  onMoveToFolder: (teamId: string, folderId: string | null) => void;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (teamId: string) => void;
}) {
  const handleDragStart = (e: DragEvent) => {
    e.dataTransfer.setData("team-id", team.id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleCardClick = (e: React.MouseEvent) => {
    if (selectionMode) {
      e.preventDefault();
      onToggleSelect?.(team.id);
    } else {
      onEdit();
    }
  };

  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          draggable={!selectionMode}
          onDragStart={handleDragStart}
          onClick={handleCardClick}
          className={`p-3 rounded-xl surface-card text-card-foreground border transition-all relative overflow-hidden group cursor-pointer active:scale-[0.98] ${
            selected ? "border-primary ring-2 ring-primary/40" : "border-border hover:border-primary/40"
          }`}
        >
          <div className="absolute left-0 top-0 bottom-0 w-1.5 rounded-l-xl overflow-hidden flex flex-col">
            {(team.colors.length > 0 ? team.colors : ["hsl(var(--primary))", "hsl(var(--secondary))"]).map((c, i) => (
              <div key={i} className="flex-1" style={{ backgroundColor: c }} />
            ))}
          </div>
          <div className="flex items-center gap-2 pl-2">
            {selectionMode ? (
              <Checkbox
                checked={selected}
                onCheckedChange={() => onToggleSelect?.(team.id)}
                onClick={stop}
                className="shrink-0"
              />
            ) : (
              <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
            )}
            <div className="w-10 h-10 flex items-center justify-center shrink-0">
              {team.logo ? (
                <img
                  src={team.logo}
                  alt=""
                  className="w-10 h-10 object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                    e.currentTarget.nextElementSibling?.classList.remove("hidden");
                  }}
                />
              ) : null}
              <Shield className={`w-5 h-5 text-muted-foreground ${team.logo ? "hidden" : ""}`} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-display font-bold text-foreground text-sm truncate">{team.name}</h3>
              <p className="text-xs text-primary font-mono">{(team.rate ?? 0).toFixed(2)}</p>
            </div>
            {!selectionMode && (
            <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={stop}>
              <Button variant="plain" size="plain"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                className="p-1.5 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground"
              >
                <Pencil className="w-3.5 h-3.5" />
              </Button>
              <Button variant="plain" size="plain"
                onClick={(e) => {
                  e.stopPropagation();
                  onDuplicate(e);
                }}
                className="p-1.5 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground"
              >
                <Copy className="w-3.5 h-3.5" />
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="plain" size="plain"
                    onClick={stop}
                    className="p-1.5 rounded-md hover:bg-destructive/20 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent onClick={stop}>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Excluir "{team.name}"?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta ação não pode ser desfeita. Se este time estiver em competições ativas, você será avisado
                      após a exclusão.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={onDelete}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Excluir mesmo assim
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
            )}
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onClick={onEdit}>
          <Pencil className="w-3.5 h-3.5 mr-2" /> Editar
        </ContextMenuItem>
        <ContextMenuItem onClick={(e) => onDuplicate(e as any)}>
          <Copy className="w-3.5 h-3.5 mr-2" /> Duplicar
        </ContextMenuItem>
        {folders.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <FolderInput className="w-3.5 h-3.5 mr-2" /> Mover para pasta
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="max-h-60 overflow-y-auto">
              {team.folderId && (
                <ContextMenuItem onClick={() => onMoveToFolder(team.id, null)}>
                  <FolderOpen className="w-3.5 h-3.5 mr-2 text-muted-foreground" /> Remover da pasta
                </ContextMenuItem>
              )}
              {folders
                .filter((f) => f.id !== team.folderId)
                .map((f) => (
                  <ContextMenuItem key={f.id} onClick={() => onMoveToFolder(team.id, f.id)}>
                    <Folder className="w-3.5 h-3.5 mr-2 text-primary" /> {f.name}
                  </ContextMenuItem>
                ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
          <Trash2 className="w-3.5 h-3.5 mr-2" /> Excluir
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
});

interface FolderNodeProps {
  folder: TeamFolder;
  foldersByParent: Map<string, TeamFolder[]>;
  teamsByFolder: Map<string, Team[]>;
  openFolders: Set<string>;
  dropTarget: { folderId: string; position: "before" | "inside" | "after" } | null;
  editingFolderId: string | null;
  editingFolderName: string;
  onToggle: (id: string) => void;
  onNavigateInto: (id: string) => void;
  onEdit: (id: string, name: string) => void;
  onRename: (id: string) => void;
  onCancelEdit: () => void;
  onEditNameChange: (name: string) => void;
  onDeleteFolder: (id: string, name: string) => void;
  onDragOver: (e: DragEvent, folderId: string) => void;
  onDragLeave: (e: DragEvent) => void;
  onDrop: (e: DragEvent, folderId: string) => void;
  onFolderDragStart: (e: DragEvent, folderId: string) => void;
  navigate: (path: string) => void;
  onDuplicate: (e: React.MouseEvent, team: Team) => void;
  onDeleteTeam: (id: string, name: string) => void;
  allFolders: TeamFolder[];
  onMoveToFolder: (teamId: string, folderId: string | null) => void;
  onMoveFolder: (folderId: string, direction: "up" | "down") => void;
  siblingCount: number;
  siblingIndex: number;
  depth?: number;
}

// 2. Otimização com memo() no FolderNode para evitar re-renderizações em cascata
const FolderNode = memo(function FolderNode({
  folder,
  foldersByParent,
  teamsByFolder,
  openFolders,
  dropTarget,
  editingFolderId,
  editingFolderName,
  onToggle,
  onNavigateInto,
  onEdit,
  onRename,
  onCancelEdit,
  onEditNameChange,
  onDeleteFolder,
  onDragOver,
  onDragLeave,
  onDrop,
  onFolderDragStart,
  navigate,
  onDuplicate,
  onDeleteTeam,
  allFolders,
  onMoveToFolder,
  onMoveFolder,
  siblingCount,
  siblingIndex,
  depth = 0,
}: FolderNodeProps) {
  const isOpen = openFolders.has(folder.id);
  // 3. Pegando de um dicionário O(1) invés de rodar .filter() na array inteira O(N)
  const folderTeams = teamsByFolder.get(folder.id) || [];
  const childFolders = foldersByParent.get(folder.id) || [];
  const dropPosition = dropTarget?.folderId === folder.id ? dropTarget.position : null;

  return (
    <div
      className={`relative rounded-xl border overflow-hidden transition-colors ${
        dropPosition === "inside" ? "border-primary bg-primary/5" : "border-border"
      }`}
      style={{ marginLeft: depth > 0 ? 0 : undefined }}
      onDragOver={(e) => onDragOver(e, folder.id)}
      onDragLeave={onDragLeave}
      onDrop={(e) => onDrop(e, folder.id)}
    >
      {dropPosition === "before" && <div className="absolute inset-x-1 top-0 z-20 h-0.5 surface-primary" />}
      {dropPosition === "after" && <div className="absolute inset-x-1 bottom-0 z-20 h-0.5 surface-primary" />}
      <div
        className="flex items-center gap-2 px-3 py-2.5 surface-item cursor-pointer hover:bg-secondary/50 transition-colors"
        onClick={() => onToggle(folder.id)}
        draggable
        onDragStart={(e) => onFolderDragStart(e, folder.id)}
      >
        <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0 cursor-grab" />
        <ChevronRight
          className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`}
        />
        {isOpen ? <FolderOpen className="w-4 h-4 text-primary" /> : <Folder className="w-4 h-4 text-primary" />}

        {editingFolderId === folder.id ? (
          <Input
            autoFocus
            value={editingFolderName}
            onChange={(e) => onEditNameChange(e.target.value)}
            onBlur={() => onRename(folder.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onRename(folder.id);
              if (e.key === "Escape") onCancelEdit();
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-6 w-36 text-xs"
          />
        ) : (
          <span
            className="font-display font-bold text-foreground text-xs flex-1 truncate cursor-pointer hover:text-primary transition-colors"
            onDoubleClick={(e) => {
              e.stopPropagation();
              onNavigateInto(folder.id);
            }}
          >
            {folder.name}
          </span>
        )}

        <span className="text-[10px] text-muted-foreground">{folderTeams.length}</span>

        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          {siblingIndex > 0 && (
            <Button variant="plain" size="plain"
              onClick={() => onMoveFolder(folder.id, "up")}
              className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
              title="Mover para cima"
            >
              <ArrowUp className="w-3 h-3" />
            </Button>
          )}
          {siblingIndex < siblingCount - 1 && (
            <Button variant="plain" size="plain"
              onClick={() => onMoveFolder(folder.id, "down")}
              className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
              title="Mover para baixo"
            >
              <ArrowDown className="w-3 h-3" />
            </Button>
          )}
          <Button variant="plain" size="plain"
            onClick={() => onEdit(folder.id, folder.name)}
            className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
          >
            <Pencil className="w-3 h-3" />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="plain" size="plain" className="p-1 rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive">
                <Trash2 className="w-3 h-3" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir pasta "{folder.name}"?</AlertDialogTitle>
                <AlertDialogDescription>
                  Os times não serão excluídos, apenas removidos da pasta.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => onDeleteFolder(folder.id, folder.name)}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Excluir
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {isOpen && (
        <div className="p-3 space-y-3">
          {/* Child folders */}
          {childFolders.map((child, i) => (
            <FolderNode
              key={child.id}
              folder={child}
              foldersByParent={foldersByParent}
              teamsByFolder={teamsByFolder}
              openFolders={openFolders}
              dropTarget={dropTarget}
              editingFolderId={editingFolderId}
              editingFolderName={editingFolderName}
              onToggle={onToggle}
              onNavigateInto={onNavigateInto}
              onEdit={onEdit}
              onRename={onRename}
              onCancelEdit={onCancelEdit}
              onEditNameChange={onEditNameChange}
              onDeleteFolder={onDeleteFolder}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              onFolderDragStart={onFolderDragStart}
              navigate={navigate}
              onDuplicate={onDuplicate}
              onDeleteTeam={onDeleteTeam}
              allFolders={allFolders}
              onMoveToFolder={onMoveToFolder}
              onMoveFolder={onMoveFolder}
              siblingCount={childFolders.length}
              siblingIndex={i}
              depth={depth + 1}
            />
          ))}
          {/* Teams in folder */}
          {folderTeams.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
              {folderTeams.map((team) => (
                <TeamCard
                  key={team.id}
                  team={team}
                  onEdit={() => navigate(`/teams/create?edit=${team.id}`)}
                  onDuplicate={(e) => onDuplicate(e, team)}
                  onDelete={() => onDeleteTeam(team.id, team.name)}
                  folders={allFolders}
                  onMoveToFolder={onMoveToFolder}
                />
              ))}
            </div>
          ) : childFolders.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-3">Pasta vazia — arraste times aqui</p>
          ) : null}
        </div>
      )}
    </div>
  );
});

export default function TeamsPage() {
  const {
    teams: allTeams,
    tournaments,
    removeTeam,
    archiveTeam,
    addTeam,
    loading,
    folders,
    addFolder,
    renameFolder,
    removeFolder,
    moveTeamToFolder,
    moveFolderToFolder,
    reorderFolder,
  } = useTournamentStore();

  // Filter out archived teams from the main list
  const teams = useMemo(() => allTeams.filter((t) => !t.isArchived), [allTeams]);

  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [sortBy, setSortBy] = useState<"name" | "rate">("name");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [openFolders, setOpenFolders] = useState<Set<string>>(() => new Set(folders.map((f) => f.id)));
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [dropTarget, setDropTarget] = useState<{
    folderId: string;
    position: "before" | "inside" | "after";
  } | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkConfirm, setShowBulkConfirm] = useState(false);

  const filteredTeams = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q && sortBy === "name") {
      // Already sorted? Avoid sorting massive arrays unless needed.
      const sorted = [...teams].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      return sorted;
    }
    const filtered = teams.filter(
      (t) =>
        (t.name || "").toLowerCase().includes(q) ||
        (t.shortName || "").toLowerCase().includes(q) ||
        (t.abbreviation || "").toLowerCase().includes(q),
    );
    if (sortBy === "rate") {
      filtered.sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
    } else {
      filtered.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    }
    return filtered;
  }, [teams, deferredSearch, sortBy]);

  // Auto-open folders containing search results
  useEffect(() => {
    if (deferredSearch.trim()) {
      const folderById = new Map(folders.map((f) => [f.id, f]));
      const foldersWithMatches = new Set<string>();
      filteredTeams.forEach((t) => {
        if (t.folderId) {
          foldersWithMatches.add(t.folderId);
          let parentId = folderById.get(t.folderId)?.parentId;
          while (parentId) {
            foldersWithMatches.add(parentId);
            parentId = folderById.get(parentId)?.parentId;
          }
        }
      });
      if (foldersWithMatches.size > 0) {
        setOpenFolders((prev) => {
          const next = new Set(prev);
          foldersWithMatches.forEach((id) => next.add(id));
          return next;
        });
      }
    }
  }, [deferredSearch, filteredTeams, folders]);

  // 4. Agrupamento para uso otimizado de pastar e times
  const teamsByFolder = useMemo(() => {
    const map = new Map<string, Team[]>();
    filteredTeams.forEach((t) => {
      const key = t.folderId || "root";
      const list = map.get(key) || [];
      list.push(t);
      map.set(key, list);
    });
    return map;
  }, [filteredTeams]);

  const foldersByParent = useMemo(() => {
    const map = new Map<string, TeamFolder[]>();
    folders.forEach((f) => {
      const key = f.parentId || "root";
      const list = map.get(key) || [];
      list.push(f);
      map.set(key, list);
    });
    map.forEach((list) => list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
    return map;
  }, [folders]);

  const currentParentKey = currentFolderId || "root";
  const unfolderedTeams = teamsByFolder.get(currentParentKey) || [];
  const rootFolders = foldersByParent.get(currentParentKey) || [];

  const toggleFolder = useCallback((id: string) => {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  // Soft delete: archive teams that are in tournaments, hard delete otherwise
  const handleDelete = useCallback(
    (id: string, name: string) => {
      const activeTournaments = (tournaments || []).filter((t) => t.teamIds && t.teamIds.includes(id));
      const hasHistory = (tournaments || []).some((t) =>
        (t.seasons || []).some((s) => s.teamIds?.includes(id) || s.standings.some((st) => st.teamId === id)),
      );
      if (activeTournaments.length > 0 || hasHistory) {
        // Soft delete: archive instead of removing
        archiveTeam(id);
        toast.warning(
          `"${name}" foi arquivado (mantido no histórico). Ainda está em ${activeTournaments.length} competição(es).`,
          { duration: 6000 },
        );
      } else {
        removeTeam(id);
        toast.success(`"${name}" excluído`);
      }
    },
    [archiveTeam, removeTeam, tournaments],
  );

  const handleDuplicate = useCallback(
    (e: React.MouseEvent, team: Team) => {
      e.stopPropagation();
      addTeam({ ...team, id: crypto.randomUUID(), name: `${team.name} (cópia)` })
        .then(() => toast.success(`"${team.name}" duplicado!`))
        .catch((err: any) => {
          if (err?.code === "TEAM_LIMIT_EXCEEDED") toast.error(err.message);
          else toast.error("Erro ao duplicar time");
        });
    },
    [addTeam],
  );

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleSelectAllVisible = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredTeams.forEach((t) => next.add(t.id));
      return next;
    });
  }, [filteredTeams]);

  const handleBulkDelete = useCallback(() => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    let archived = 0;
    let removed = 0;
    ids.forEach((id) => {
      const team = allTeams.find((t) => t.id === id);
      if (!team) return;
      const inActive = (tournaments || []).some((t) => t.teamIds && t.teamIds.includes(id));
      const hasHistory = (tournaments || []).some((t) =>
        (t.seasons || []).some((s) => s.teamIds?.includes(id) || s.standings.some((st) => st.teamId === id)),
      );
      if (inActive || hasHistory) {
        archiveTeam(id);
        archived++;
      } else {
        removeTeam(id);
        removed++;
      }
    });
    setShowBulkConfirm(false);
    exitSelectionMode();
    if (removed > 0 && archived > 0) {
      toast.success(`${removed} time(s) excluído(s), ${archived} arquivado(s)`);
    } else if (removed > 0) {
      toast.success(`${removed} time(s) excluído(s)`);
    } else if (archived > 0) {
      toast.warning(`${archived} time(s) arquivado(s) (mantidos no histórico)`);
    }
  }, [selectedIds, allTeams, tournaments, archiveTeam, removeTeam, exitSelectionMode]);

  const handleAddFolder = async () => {
    const id = await addFolder("Nova Pasta");
    if (id) {
      setOpenFolders((prev) => new Set(prev).add(id));
      setEditingFolderId(id);
      setEditingFolderName("Nova Pasta");
      toast.success("Pasta criada!");
    }
  };

  const handleRenameFolder = useCallback(
    (id: string) => {
      if (editingFolderId !== id) return;
      const trimmed = editingFolderName.trim();
      if (trimmed) {
        renameFolder(id, trimmed);
        toast.success("Pasta renomeada!");
      }
      setEditingFolderId(null);
    },
    [editingFolderId, editingFolderName, renameFolder],
  );

  const handleDeleteFolder = useCallback(
    (id: string, name: string) => {
      removeFolder(id);
      toast.success(`Pasta "${name}" excluída`);
    },
    [removeFolder],
  );

  const handleDragOver = useCallback((e: DragEvent, folderId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const isFolder = e.dataTransfer.types.includes("folder-id");
    if (!isFolder) {
      setDropTarget({ folderId, position: "inside" });
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetY = e.clientY - rect.top;
    const headerHeight = Math.min(44, rect.height);
    const position = offsetY < 10 ? "before" : offsetY <= headerHeight - 10 ? "inside" : "after";
    setDropTarget({ folderId, position });
  }, []);

  const handleDragLeave = useCallback((e: DragEvent) => {
    const next = e.relatedTarget;
    if (next instanceof Node && e.currentTarget.contains(next)) return;
    setDropTarget(null);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent, folderId: string) => {
      e.preventDefault();
      e.stopPropagation();
      const position = dropTarget?.folderId === folderId ? dropTarget.position : "inside";
      setDropTarget(null);

      const teamId = e.dataTransfer.getData("team-id");
      const sourceFolderId = e.dataTransfer.getData("folder-id");

      if (teamId) {
        moveTeamToFolder(teamId, folderId);
        toast.success("Time movido!");
      } else if (sourceFolderId && sourceFolderId !== folderId) {
        // 5. Prevenção principal do LOOP INFINITO
        let isDescendant = false;
        let currentId: string | null = folderId;

        while (currentId) {
          if (currentId === sourceFolderId) {
            isDescendant = true;
            break;
          }
          const currentFolder = folders.find((f) => f.id === currentId);
          currentId = currentFolder?.parentId || null;
        }

        if (isDescendant) {
          toast.error("Você não pode mover uma pasta para dentro de si mesma ou de suas subpastas.");
          return;
        }

        if (position === "inside") {
          moveFolderToFolder(sourceFolderId, folderId);
          setOpenFolders((prev) => new Set(prev).add(folderId));
        } else {
          reorderFolder(sourceFolderId, folderId, position);
        }
        toast.success(position === "inside" ? "Pasta encaixada!" : "Ordem das pastas atualizada!");
      }
    },
    [dropTarget, moveTeamToFolder, moveFolderToFolder, reorderFolder, folders],
  );

  const handleFolderDragStart = useCallback((e: DragEvent, folderId: string) => {
    e.stopPropagation();
    e.dataTransfer.setData("folder-id", folderId);
    e.dataTransfer.effectAllowed = "move";
  }, []);

  const handleMoveToFolder = useCallback(
    (teamId: string, folderId: string | null) => {
      moveTeamToFolder(teamId, folderId);
      toast.success(folderId ? "Time movido para a pasta!" : "Time removido da pasta!");
    },
    [moveTeamToFolder],
  );

  const handleMoveFolder = useCallback((folderId: string, direction: "up" | "down") => {
    const { folders: currentFolders } = useTournamentStore.getState();
    const folder = currentFolders.find((f) => f.id === folderId);
    if (!folder) return;
    const siblings = currentFolders.filter((f) => (f.parentId || null) === (folder.parentId || null));
    const idx = siblings.findIndex((f) => f.id === folderId);
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;
    const swapFolder = siblings[swapIdx];
    reorderFolder(folderId, swapFolder.id, direction === "up" ? "before" : "after");
  }, [reorderFolder]);

  const handleRootDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setDropTarget(null);
      const teamId = e.dataTransfer.getData("team-id");
      const folderId = e.dataTransfer.getData("folder-id");
      if (teamId) {
        moveTeamToFolder(teamId, null);
        toast.success("Time removido da pasta!");
      } else if (folderId) {
        moveFolderToFolder(folderId, null);
        toast.success("Pasta movida para raiz!");
      }
    },
    [moveTeamToFolder, moveFolderToFolder],
  );

  return (
    <PageContainer width="padrao" className="">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <PageHeader title={<>Meus Times</>} description={<>Gerencie e organize seus times</>} />
          
        </div>
        <div className="flex items-center gap-2">
          {teams.length > 0 && (
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Buscar time..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
          )}
          {teams.length > 0 && (
            <div className="flex items-center rounded-lg border border-border overflow-hidden shrink-0">
              <Button variant="plain" size="plain"
                onClick={() => setSortBy("name")}
                className={`px-3 py-2 text-xs font-medium transition-colors ${sortBy === "name" ? "skin-action surface-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary"}`}
              >
                A-Z
              </Button>
              <Button variant="plain" size="plain"
                onClick={() => setSortBy("rate")}
                className={`px-3 py-2 text-xs font-medium transition-colors ${sortBy === "rate" ? "skin-action surface-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary"}`}
              >
                Rate
              </Button>
            </div>
          )}
          {folders.length > 0 && (
            <Button variant="plain" size="plain"
              onClick={() => {
                const allOpen = folders.every((f) => openFolders.has(f.id));
                setOpenFolders(allOpen ? new Set() : new Set(folders.map((f) => f.id)));
              }}
              title={folders.every((f) => openFolders.has(f.id)) ? "Fechar todas as pastas" : "Abrir todas as pastas"}
              className="p-2 rounded-lg border border-border hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors shrink-0"
            >
              <ChevronsDownUp className="w-4 h-4" />
            </Button>
          )}
          <Button variant="plain" size="plain"
            onClick={handleAddFolder}
            title="Nova pasta"
            className="p-2 rounded-lg border border-border hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors shrink-0"
          >
            <FolderPlus className="w-4 h-4" />
          </Button>
          {teams.length > 0 && (
            <Button variant="plain" size="plain"
              onClick={() => (selectionMode ? exitSelectionMode() : setSelectionMode(true))}
              title={selectionMode ? "Sair do modo seleção" : "Selecionar times"}
              className={`p-2 rounded-lg border transition-colors shrink-0 ${
                selectionMode
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border hover:bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {selectionMode ? <X className="w-4 h-4" /> : <CheckSquare className="w-4 h-4" />}
            </Button>
          )}
        </div>
      </div>

      {selectionMode && (
        <div className="mb-4 flex items-center gap-3 p-3 rounded-xl border border-primary/40 bg-primary/5">
          <span className="text-sm font-medium text-foreground">
            {selectedIds.size} time{selectedIds.size === 1 ? "" : "s"} selecionado{selectedIds.size === 1 ? "" : "s"}
          </span>
          <Button variant="plain" size="plain"
            onClick={handleSelectAllVisible}
            className="text-xs text-primary hover:underline"
          >
            Selecionar todos visíveis ({filteredTeams.length})
          </Button>
          <Button variant="plain" size="plain"
            onClick={() => setSelectedIds(new Set())}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Limpar seleção
          </Button>
          <div className="flex-1" />
          <AlertDialog open={showBulkConfirm} onOpenChange={setShowBulkConfirm}>
            <AlertDialogTrigger asChild>
              <Button variant="plain" size="plain"
                disabled={selectedIds.size === 0}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Excluir selecionados
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir {selectedIds.size} time(s)?</AlertDialogTitle>
                <AlertDialogDescription>
                  Times com histórico em competições serão arquivados (mantidos no histórico). Os demais serão excluídos
                  permanentemente. Esta ação não pode ser desfeita.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleBulkDelete}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Excluir / Arquivar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      {/* Breadcrumb */}
      <FolderBreadcrumb
        currentFolderId={currentFolderId}
        folders={folders}
        rootLabel="Times"
        onNavigate={setCurrentFolderId}
      />

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-4 rounded-xl border border-border">
              <div className="flex items-center gap-3">
                <Skeleton className="w-12 h-12 rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="space-y-4"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => handleRootDrop(e as unknown as DragEvent)}
        >
          {/* When searching or selecting, show all results flat (outside folders) */}
          {deferredSearch.trim() || selectionMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredTeams.map((team, index) => (
                <motion.div
                  key={team.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index, 20) * 0.02 }}
                >
                  <TeamCard
                    team={team}
                    onEdit={() => navigate(`/teams/create?edit=${team.id}`)}
                    onDuplicate={(e) => handleDuplicate(e, team)}
                    onDelete={() => handleDelete(team.id, team.name)}
                    folders={folders}
                    onMoveToFolder={handleMoveToFolder}
                    selectionMode={selectionMode}
                    selected={selectedIds.has(team.id)}
                    onToggleSelect={toggleSelect}
                  />
                </motion.div>
              ))}
            </div>
          ) : (
            <>
              {/* Folders */}
              {rootFolders.map((folder, i) => (
                <FolderNode
                  key={folder.id}
                  folder={folder}
                  foldersByParent={foldersByParent}
                  teamsByFolder={teamsByFolder}
                  openFolders={openFolders}
                   dropTarget={dropTarget}
                  editingFolderId={editingFolderId}
                  editingFolderName={editingFolderName}
                  onToggle={toggleFolder}
                  onNavigateInto={setCurrentFolderId}
                  onEdit={(id, name) => {
                    setEditingFolderId(id);
                    setEditingFolderName(name);
                  }}
                  onRename={handleRenameFolder}
                  onCancelEdit={() => setEditingFolderId(null)}
                  onEditNameChange={setEditingFolderName}
                  onDeleteFolder={handleDeleteFolder}
                  onDragOver={handleDragOver as any}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop as any}
                  onFolderDragStart={handleFolderDragStart as any}
                  navigate={navigate}
                  onDuplicate={handleDuplicate}
                  onDeleteTeam={handleDelete}
                  allFolders={folders}
                  onMoveToFolder={handleMoveToFolder}
                  onMoveFolder={handleMoveFolder}
                  siblingCount={rootFolders.length}
                  siblingIndex={i}
                />
              ))}
              {/* Unfoldered teams */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {unfolderedTeams.map((team, index) => (
                  <motion.div
                    key={team.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index, 20) * 0.02 }}
                  >
                    <TeamCard
                      team={team}
                      onEdit={() => navigate(`/teams/create?edit=${team.id}`)}
                      onDuplicate={(e) => handleDuplicate(e, team)}
                      onDelete={() => handleDelete(team.id, team.name)}
                      folders={folders}
                      onMoveToFolder={handleMoveToFolder}
                    />
                  </motion.div>
                ))}

                <MotionButton variant="plain" size="plain"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  onClick={() => navigate("/teams/create")}
                  className="h-[76px] rounded-xl border-2 border-dashed border-border hover:border-primary/50 flex items-center justify-center transition-all hover:bg-primary/5"
                >
                  <Plus className="w-8 h-8 text-muted-foreground" />
                </MotionButton>
              </div>

              {teams.length === 0 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.3 }}
                  className="text-center py-16"
                >
                  <Shield className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground text-sm">Nenhum time criado ainda</p>
                </motion.div>
              )}

              {teams.length > 0 && filteredTeams.length === 0 && deferredSearch && (
                <div className="text-center py-12">
                  <Search className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground text-sm">Nenhum time encontrado para "{deferredSearch}"</p>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </PageContainer>
  );
}
