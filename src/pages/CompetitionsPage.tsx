import { MotionButton } from "@/components/MotionButton";
import { PageHeader } from "@/components/PageHeader";
import { PageContainer } from "@/components/PageContainer";
import { Button } from "@/components/ui/button";
// Extracted from the old HomePage – lists all competitions
import { useState, useCallback, DragEvent, useMemo, memo, useEffect } from "react";
import { motion } from "framer-motion";
import FolderBreadcrumb from "@/components/FolderBreadcrumb";
import {
  Trophy,
  Plus,
  Pencil,
  Trash2,
  Search,
  FolderPlus,
  Folder,
  FolderOpen,
  ChevronRight,
  GripVertical,
  Copy,
  FolderInput,
  ArrowUp,
  ArrowDown,
  ChevronsDownUp,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { useNavigate } from "react-router-dom";
import { useTournamentStore } from "@/store/tournamentStore";
import { toast } from "sonner";
import { Tournament, TournamentFolder } from "@/types/tournament";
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

const formatLabels: Record<string, string> = {
  liga: "Liga",
  grupos: "Grupos + Mata-Mata",
  "mata-mata": "Mata-Mata",
  suico: "Sistema Suíço",
};

const CompetitionCard = memo(function CompetitionCard({
  tournament,
  onNavigate,
  onDelete,
  onDuplicate,
  folders,
  onMoveToFolder,
}: {
  tournament: Tournament;
  onNavigate: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  folders: TournamentFolder[];
  onMoveToFolder: (tournamentId: string, folderId: string | null) => void;
}) {
  const handleDragStart = (e: DragEvent) => {
    e.dataTransfer.setData("tournament-id", tournament.id);
    e.dataTransfer.effectAllowed = "move";
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div draggable onDragStart={handleDragStart} onClick={onNavigate} className="group cursor-pointer">
          <motion.div
            whileHover={{ y: -2, boxShadow: "0 8px 30px hsl(var(--primary) / 0.12)" }}
            className="h-[120px] p-5 rounded-xl surface-card text-card-foreground border border-border hover:border-primary/30 transition-all relative cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-start gap-4 h-full">
              <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0 mt-3" />
              <div className="w-11 h-11 rounded-lg surface-item flex items-center justify-center shrink-0">
                {tournament.logo ? (
                  <img src={tournament.logo} alt="" className="w-9 h-9 object-contain rounded" />
                ) : (
                  <Trophy className="w-5 h-5 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1 flex flex-col justify-center">
                <h3 className="font-display font-bold text-foreground text-sm truncate leading-tight">
                  {tournament.name}
                </h3>
                <p className="text-xs text-primary mt-1">
                  {tournament.sport} <span className="text-muted-foreground mx-0.5">·</span> {tournament.year}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {formatLabels[tournament.format]} · {tournament.numberOfTeams} times
                </p>
              </div>
              <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                <Button variant="plain" size="plain"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate();
                  }}
                  className="p-1.5 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                  title="Editar"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button variant="plain" size="plain"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDuplicate();
                  }}
                  className="p-1.5 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                  title="Duplicar"
                >
                  <Copy className="w-3.5 h-3.5" />
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="plain" size="plain"
                      onClick={(e) => e.stopPropagation()}
                      className="p-1.5 rounded-md hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Excluir "{tournament.name}"?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Esta ação não pode ser desfeita. Todos os dados da competição serão perdidos.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={onDelete}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        Excluir
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          </motion.div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onClick={onNavigate}>
          <Pencil className="w-3.5 h-3.5 mr-2" /> Abrir
        </ContextMenuItem>
        <ContextMenuItem onClick={onDuplicate}>
          <Copy className="w-3.5 h-3.5 mr-2" /> Duplicar
        </ContextMenuItem>
        {folders.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <FolderInput className="w-3.5 h-3.5 mr-2" /> Mover para pasta
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="max-h-60 overflow-y-auto">
              {tournament.folderId && (
                <ContextMenuItem onClick={() => onMoveToFolder(tournament.id, null)}>
                  <FolderOpen className="w-3.5 h-3.5 mr-2 text-muted-foreground" /> Remover da pasta
                </ContextMenuItem>
              )}
              {folders
                .filter((f) => f.id !== tournament.folderId)
                .map((f) => (
                  <ContextMenuItem key={f.id} onClick={() => onMoveToFolder(tournament.id, f.id)}>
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
  folder: TournamentFolder;
  foldersByParent: Map<string, TournamentFolder[]>;
  tournamentsByFolder: Map<string, Tournament[]>;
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
  onDeleteTournament: (id: string, name: string) => void;
  onDuplicateTournament: (id: string) => void;
  allFolders: TournamentFolder[];
  onMoveToFolder: (tournamentId: string, folderId: string | null) => void;
  onMoveFolder: (folderId: string, direction: "up" | "down") => void;
  siblingCount: number;
  siblingIndex: number;
  depth?: number;
}

const CompetitionFolderNode = memo(function CompetitionFolderNode({
  folder,
  foldersByParent,
  tournamentsByFolder,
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
  onDeleteTournament,
  onDuplicateTournament,
  allFolders,
  onMoveToFolder,
  onMoveFolder,
  siblingCount,
  siblingIndex,
  depth = 0,
}: FolderNodeProps) {
  const isOpen = openFolders.has(folder.id);
  const folderTournaments = tournamentsByFolder.get(folder.id) || [];
  const childFolders = foldersByParent.get(folder.id) || [];
  const dropPosition = dropTarget?.folderId === folder.id ? dropTarget.position : null;

  return (
    <div
      className={`relative rounded-xl border overflow-hidden transition-colors ${
        dropPosition === "inside" ? "border-primary bg-primary/5" : "border-border"
      }`}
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

        <span className="text-[10px] text-muted-foreground">{folderTournaments.length}</span>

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
                  As competições não serão excluídas, apenas removidas da pasta.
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
          {childFolders.map((child, i) => (
            <CompetitionFolderNode
              key={child.id}
              folder={child}
              foldersByParent={foldersByParent}
              tournamentsByFolder={tournamentsByFolder}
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
              onDeleteTournament={onDeleteTournament}
              onDuplicateTournament={onDuplicateTournament}
              allFolders={allFolders}
              onMoveToFolder={onMoveToFolder}
              onMoveFolder={onMoveFolder}
              siblingCount={childFolders.length}
              siblingIndex={i}
              depth={depth + 1}
            />
          ))}
          {folderTournaments.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {folderTournaments.map((t) => (
                <CompetitionCard
                  key={t.id}
                  tournament={t}
                  onNavigate={() => navigate(`/tournament/${t.id}`)}
                  onDelete={() => onDeleteTournament(t.id, t.name)}
                  onDuplicate={() => onDuplicateTournament(t.id)}
                  folders={allFolders}
                  onMoveToFolder={onMoveToFolder}
                />
              ))}
            </div>
          ) : childFolders.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-3">Pasta vazia — arraste competições aqui</p>
          ) : null}
        </div>
      )}
    </div>
  );
});

export default function CompetitionsPage() {
  const {
    tournaments,
    removeTournament,
    duplicateTournament,
    loading,
    tournamentFolders,
    addTournamentFolder,
    renameTournamentFolder,
    removeTournamentFolder,
    moveTournamentToFolder,
    moveTournamentFolderToFolder,
    reorderTournamentFolder,
  } = useTournamentStore();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [openFolders, setOpenFolders] = useState<Set<string>>(() => new Set(tournamentFolders.map((f) => f.id)));
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [dropTarget, setDropTarget] = useState<{
    folderId: string;
    position: "before" | "inside" | "after";
  } | null>(null);

  // Keep new folders auto-open
  useEffect(() => {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      tournamentFolders.forEach((f) => next.add(f.id));
      return next;
    });
  }, [tournamentFolders]);

  const filteredTournaments = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return tournaments;
    return tournaments.filter(
      (t) => t.name.toLowerCase().includes(q) || t.sport.toLowerCase().includes(q) || String(t.year).includes(q),
    );
  }, [tournaments, search]);

  // Auto-open folders containing search results
  useEffect(() => {
    if (search.trim()) {
      const foldersWithMatches = new Set<string>();
      filteredTournaments.forEach((t) => {
        if (t.folderId) {
          foldersWithMatches.add(t.folderId);
          let parentId = tournamentFolders.find((f) => f.id === t.folderId)?.parentId;
          while (parentId) {
            foldersWithMatches.add(parentId);
            parentId = tournamentFolders.find((f) => f.id === parentId)?.parentId;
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
  }, [search, filteredTournaments, tournamentFolders]);

  const tournamentsByFolder = useMemo(() => {
    const map = new Map<string, Tournament[]>();
    filteredTournaments.forEach((t) => {
      const key = t.folderId || "root";
      const list = map.get(key) || [];
      list.push(t);
      map.set(key, list);
    });
    return map;
  }, [filteredTournaments]);

  const foldersByParent = useMemo(() => {
    const map = new Map<string, TournamentFolder[]>();
    tournamentFolders.forEach((f) => {
      const key = f.parentId || "root";
      const list = map.get(key) || [];
      list.push(f);
      map.set(key, list);
    });
    map.forEach((list) => list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
    return map;
  }, [tournamentFolders]);

  const currentParentKey = currentFolderId || "root";
  const unfolderedTournaments = tournamentsByFolder.get(currentParentKey) || [];
  const rootFolders = foldersByParent.get(currentParentKey) || [];

  const toggleFolder = useCallback((id: string) => {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const handleDelete = useCallback(
    (id: string, name: string) => {
      removeTournament(id);
      toast.success(`"${name}" excluído`);
    },
    [removeTournament],
  );

  const handleDuplicate = useCallback(
    async (id: string) => {
      const newId = await duplicateTournament(id);
      if (newId) toast.success("Competição duplicada!");
    },
    [duplicateTournament],
  );

  const handleAddFolder = async () => {
    const id = await addTournamentFolder("Nova Pasta");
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
        renameTournamentFolder(id, trimmed);
        toast.success("Pasta renomeada!");
      }
      setEditingFolderId(null);
    },
    [editingFolderId, editingFolderName, renameTournamentFolder],
  );

  const handleDeleteFolder = useCallback(
    (id: string, name: string) => {
      removeTournamentFolder(id);
      toast.success(`Pasta "${name}" excluída`);
    },
    [removeTournamentFolder],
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

      const tournamentId = e.dataTransfer.getData("tournament-id");
      const sourceFolderId = e.dataTransfer.getData("folder-id");

      if (tournamentId) {
        moveTournamentToFolder(tournamentId, folderId);
        toast.success("Competição movida!");
      } else if (sourceFolderId && sourceFolderId !== folderId) {
        let isDescendant = false;
        let currentId: string | null = folderId;
        while (currentId) {
          if (currentId === sourceFolderId) {
            isDescendant = true;
            break;
          }
          const currentFolder = tournamentFolders.find((f) => f.id === currentId);
          currentId = currentFolder?.parentId || null;
        }
        if (isDescendant) {
          toast.error("Não é possível mover para uma subpasta própria");
          return;
        }
        if (position === "inside") {
          moveTournamentFolderToFolder(sourceFolderId, folderId);
          setOpenFolders((prev) => new Set(prev).add(folderId));
        } else {
          reorderTournamentFolder(sourceFolderId, folderId, position);
        }
        toast.success(position === "inside" ? "Pasta encaixada!" : "Ordem das pastas atualizada!");
      }
    },
    [dropTarget, moveTournamentToFolder, moveTournamentFolderToFolder, reorderTournamentFolder, tournamentFolders],
  );

  const handleFolderDragStart = useCallback((e: DragEvent, folderId: string) => {
    e.dataTransfer.setData("folder-id", folderId);
    e.dataTransfer.effectAllowed = "move";
  }, []);

  const handleMoveToFolder = useCallback(
    (tournamentId: string, folderId: string | null) => {
      moveTournamentToFolder(tournamentId, folderId);
      toast.success(folderId ? "Competição movida para a pasta!" : "Competição removida da pasta!");
    },
    [moveTournamentToFolder],
  );

  const handleMoveFolder = useCallback((folderId: string, direction: "up" | "down") => {
    const { tournamentFolders: currentFolders } = useTournamentStore.getState();
    const folder = currentFolders.find((f) => f.id === folderId);
    if (!folder) return;
    const siblings = currentFolders.filter((f) => (f.parentId || null) === (folder.parentId || null));
    const idx = siblings.findIndex((f) => f.id === folderId);
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;
    const swapFolder = siblings[swapIdx];
    reorderTournamentFolder(folderId, swapFolder.id, direction === "up" ? "before" : "after");
  }, [reorderTournamentFolder]);

  const handleRootDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setDropTarget(null);
      const tournamentId = e.dataTransfer.getData("tournament-id");
      const sourceFolderId = e.dataTransfer.getData("folder-id");
      if (tournamentId) {
        moveTournamentToFolder(tournamentId, null);
        toast.success("Competição removida da pasta!");
      } else if (sourceFolderId) {
        moveTournamentFolderToFolder(sourceFolderId, null);
        toast.success("Pasta movida para raiz!");
      }
    },
    [moveTournamentToFolder, moveTournamentFolderToFolder],
  );

  return (
    <PageContainer width="padrao" className="" onDragOver={(e) => e.preventDefault()} onDrop={handleRootDrop}>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <PageHeader title={<>Minhas Competições</>} description={<>Gerencie suas competições</>} />
          
        </div>
        <div className="flex items-center gap-2">
          {tournamentFolders.length > 0 && (
            <Button variant="plain" size="plain"
              onClick={() => {
                const allOpen = tournamentFolders.every((f) => openFolders.has(f.id));
                setOpenFolders(allOpen ? new Set() : new Set(tournamentFolders.map((f) => f.id)));
              }}
              title={
                tournamentFolders.every((f) => openFolders.has(f.id))
                  ? "Fechar todas as pastas"
                  : "Abrir todas as pastas"
              }
              className="p-2 rounded-lg border border-border hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors shrink-0"
            >
              <ChevronsDownUp className="w-4 h-4" />
            </Button>
          )}
          <MotionButton variant="plain" size="plain"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleAddFolder}
            className="hidden sm:inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/50 font-medium text-sm transition-colors"
          >
            <FolderPlus className="w-4 h-4" />
            Pasta
          </MotionButton>
          {tournaments.length > 0 && (
            <MotionButton variant="plain" size="plain"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => navigate("/tournament/create")}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 rounded-lg skin-action surface-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors shadow-glow"
            >
              <Plus className="w-4 h-4" />
              Nova Competição
            </MotionButton>
          )}
        </div>
      </div>

      {/* Search */}
      {tournaments.length > 0 && (
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Pesquisar competições..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-10"
          />
        </div>
      )}

      {/* Breadcrumb */}
      <FolderBreadcrumb
        currentFolderId={currentFolderId}
        folders={tournamentFolders}
        rootLabel="Competições"
        onNavigate={setCurrentFolderId}
      />

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-[120px] p-5 rounded-xl border border-border surface-card text-card-foreground">
              <div className="flex items-start gap-4">
                <Skeleton className="w-11 h-11 rounded-lg shrink-0" />
                <div className="flex-1 space-y-2.5 pt-0.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Folders */}
          {rootFolders.length > 0 && (
            <div className="space-y-3 mb-6">
              {rootFolders.map((folder, i) => (
                <CompetitionFolderNode
                  key={folder.id}
                  folder={folder}
                  foldersByParent={foldersByParent}
                  tournamentsByFolder={tournamentsByFolder}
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
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onFolderDragStart={handleFolderDragStart}
                  navigate={navigate}
                  onDeleteTournament={handleDelete}
                  onDuplicateTournament={handleDuplicate}
                  allFolders={tournamentFolders}
                  onMoveToFolder={handleMoveToFolder}
                  onMoveFolder={handleMoveFolder}
                  siblingCount={rootFolders.length}
                  siblingIndex={i}
                />
              ))}
            </div>
          )}

          {/* Unfoldered tournaments */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {unfolderedTournaments.map((t, index) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
              >
                <CompetitionCard
                  tournament={t}
                  onNavigate={() => navigate(`/tournament/${t.id}`)}
                  onDelete={() => handleDelete(t.id, t.name)}
                  onDuplicate={() => handleDuplicate(t.id)}
                  folders={tournamentFolders}
                  onMoveToFolder={handleMoveToFolder}
                />
              </motion.div>
            ))}

            <MotionButton variant="plain" size="plain"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={() => navigate("/tournament/create")}
              className="h-[120px] rounded-xl border-2 border-dashed border-border hover:border-primary/40 flex items-center justify-center gap-2 transition-all hover:bg-primary/5 text-muted-foreground hover:text-primary"
            >
              <Plus className="w-5 h-5" />
              <span className="text-sm font-medium">Adicionar</span>
            </MotionButton>
          </div>

          {tournaments.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, type: "spring", stiffness: 100 }}
              className="text-center py-24 px-6"
            >
              <motion.div
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.5, type: "spring" }}
                className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-5"
              >
                <Trophy className="w-8 h-8 text-primary/60" />
              </motion.div>
              <h3 className="text-lg font-display font-bold text-foreground mb-2">Nenhuma competição ainda</h3>
              <p className="text-sm text-muted-foreground max-w-xs mx-auto mb-6">
                Crie sua primeira competição para começar a organizar torneios, ligas e campeonatos.
              </p>
              <MotionButton variant="plain" size="plain"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => navigate("/tournament/create")}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg skin-action surface-primary text-primary-foreground font-display font-semibold text-sm shadow-glow hover:bg-primary/90 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Criar Competição
              </MotionButton>
            </motion.div>
          )}

          {search && filteredTournaments.length === 0 && tournaments.length > 0 && (
            <div className="text-center py-12">
              <Search className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">Nenhuma competição encontrada para "{search}"</p>
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
