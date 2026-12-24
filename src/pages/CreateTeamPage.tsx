import { PageHeader } from "@/components/PageHeader";
import { PageContainer } from "@/components/PageContainer";
import { useState, useEffect, useCallback } from "react";
import { motion, Reorder } from "framer-motion";
import { ArrowLeft, Loader2, Trash2, Plus, GripVertical } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTournamentStore } from "@/store/tournamentStore";
import { toast } from "sonner";
import { revokeImagePreview } from "@/lib/imageUtils";
import { uploadLogo } from "@/lib/storageUtils";
import { supabase } from "@/integrations/supabase/client";
import TeamHistoryEditor from "@/components/TeamHistoryEditor";
import ImageUpload from "@/components/ImageUpload";

// Função auxiliar para extrair o caminho correto do arquivo na nuvem a partir da URL pública
const extractFilePathFromUrl = (url: string, bucketName: string) => {
  if (!url) return null;
  const urlParts = url.split(`/public/${bucketName}/`);
  return urlParts.length === 2 ? urlParts[1] : null;
};

export default function CreateTeamPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("edit");
  const { teams, loading, addTeam, updateTeam } = useTournamentStore();
  const existingTeam = editId ? teams.find((t) => t.id === editId) : null;

  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [abbreviation, setAbbreviation] = useState("");
  const [foundingYear, setFoundingYear] = useState("");
  const [colorItems, setColorItems] = useState<{ id: string; value: string }[]>([
    { id: crypto.randomUUID(), value: "#1e40af" },
    { id: crypto.randomUUID(), value: "#ffffff" },
  ]);
  const [rate, setRate] = useState("3.00");

  // logoUrl = persisted Storage URL (saved to DB)
  const [logoUrl, setLogoUrl] = useState<string | undefined>(undefined);
  // previewUrl = temporary Object URL for display only
  const [previewUrl, setPreviewUrl] = useState<string | undefined>(undefined);
  // pendingBlob = WebP blob waiting to be uploaded on submit
  const [pendingBlob, setPendingBlob] = useState<{ blob: Blob; filename: string } | null>(null);

  // Escudo monocromático
  const [monoLogoUrl, setMonoLogoUrl] = useState<string | undefined>(undefined);
  const [monoPreviewUrl, setMonoPreviewUrl] = useState<string | undefined>(undefined);
  const [monoPendingBlob, setMonoPendingBlob] = useState<{ blob: Blob; filename: string } | null>(null);

  const [uploading, setUploading] = useState(false);
  const [initialized, setInitialized] = useState(false);

  // Revoke Object URLs on unmount to free memory
  useEffect(() => {
    return () => {
      if (previewUrl) revokeImagePreview(previewUrl);
    };
  }, [previewUrl]);

  // Populate form when team data loads
  useEffect(() => {
    if (existingTeam && !initialized) {
      setName(existingTeam.name);
      setShortName(existingTeam.shortName || "");
      setAbbreviation(existingTeam.abbreviation || "");
      setFoundingYear(existingTeam.foundingYear?.toString() || "");
      setColorItems(
        (existingTeam.colors?.length ? [...existingTeam.colors] : ["#333333", "#cccccc"]).map((c) => ({
          id: crypto.randomUUID(),
          value: c,
        })),
      );
      setRate(existingTeam.rate?.toString() || "3.00");
      setLogoUrl(existingTeam.logo);
      setPreviewUrl(existingTeam.logo); // show existing logo (Storage URL)
      setMonoLogoUrl(existingTeam.monoLogo);
      setMonoPreviewUrl(existingTeam.monoLogo);
      setInitialized(true);
    }
  }, [existingTeam, initialized]);

  const handleImageSelected = useCallback(
    (result: { previewUrl: string; blob: Blob; filename: string }) => {
      if (previewUrl?.startsWith("blob:")) revokeImagePreview(previewUrl);
      setPreviewUrl(result.previewUrl);
      setPendingBlob({ blob: result.blob, filename: result.filename });
    },
    [previewUrl],
  );

  const handleMonoSelected = useCallback(
    (result: { previewUrl: string; blob: Blob; filename: string }) => {
      if (monoPreviewUrl?.startsWith("blob:")) revokeImagePreview(monoPreviewUrl);
      setMonoPreviewUrl(result.previewUrl);
      setMonoPendingBlob({ blob: result.blob, filename: result.filename });
    },
    [monoPreviewUrl],
  );

  const handleRemoveMono = () => {
    if (monoPreviewUrl?.startsWith("blob:")) revokeImagePreview(monoPreviewUrl);
    setMonoPreviewUrl(undefined);
    setMonoPendingBlob(null);
  };

  const handleRemoveLogo = () => {
    if (previewUrl?.startsWith("blob:")) revokeImagePreview(previewUrl);
    setPreviewUrl(undefined);
    // NÃO limpe logoUrl aqui, precisamos dele no submit para saber o que deletar do Supabase
    setPendingBlob(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Digite o nome do time");
      return;
    }

    setUploading(true);
    let finalLogoUrl = logoUrl; // default: keep existing URL
    let finalMonoUrl = monoLogoUrl;

    try {
      const teamId = editId || crypto.randomUUID();
      const { data: authData, error: authError } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      const currentUserId = authData.user?.id;

      if (!currentUserId) {
        throw new Error("Usuário não autenticado");
      }

      const teamData = {
        name: name.trim(),
        shortName: shortName.trim() || name.trim().substring(0, 10),
        abbreviation: abbreviation.trim() || name.trim().substring(0, 4).toUpperCase(),
        foundingYear: foundingYear ? parseInt(foundingYear) : undefined,
        colors: colorItems.map((c) => c.value),
        rate: Math.min(9.99, Math.max(0.01, parseFloat(rate) || 3)),
        logo: logoUrl, // temporariamente mantém a URL antiga
      };

      // Se é criação, salva o time ANTES do upload (para que check_logo_ownership funcione)
      if (!editId) {
        await addTeam({ id: teamId, ...teamData });
      }

      const { data: insertedTeam, error: teamReadError } = await supabase
        .from("teams")
        .select("id, user_id")
        .eq("id", teamId)
        .single();

      if (teamReadError) {
        throw teamReadError;
      }

      if (insertedTeam?.user_id !== currentUserId) {
        throw new Error("Sessão inválida para enviar o escudo deste time");
      }

      // Cenário 1: Usuário escolheu uma imagem nova
      if (pendingBlob) {
        const path = `teams/${teamId}_${Date.now()}.webp`;

        // Se tinha imagem antiga, deleta da nuvem antes de subir a nova
        if (logoUrl) {
          const oldPath = extractFilePathFromUrl(logoUrl, "logos");
          if (oldPath) {
            await supabase.storage.from("logos").remove([oldPath]);
          }
        }

        finalLogoUrl = await uploadLogo(pendingBlob.blob, path, {
          upsert: false,
          retries: 2,
        });

        if (previewUrl?.startsWith("blob:")) revokeImagePreview(previewUrl);
        setPreviewUrl(finalLogoUrl);
        setPendingBlob(null);
      }
      // Cenário 2: Usuário removeu a imagem e não escolheu nenhuma nova
      else if (!previewUrl && logoUrl) {
        const oldPath = extractFilePathFromUrl(logoUrl, "logos");
        if (oldPath) {
          await supabase.storage.from("logos").remove([oldPath]);
        }
        finalLogoUrl = undefined;
      }

      // Escudo monocromático
      if (monoPendingBlob) {
        const monoPath = `teams/${teamId}_mono_${Date.now()}.webp`;
        if (monoLogoUrl) {
          const oldMono = extractFilePathFromUrl(monoLogoUrl, "logos");
          if (oldMono) await supabase.storage.from("logos").remove([oldMono]);
        }
        finalMonoUrl = await uploadLogo(monoPendingBlob.blob, monoPath, { upsert: false, retries: 2 });
        if (monoPreviewUrl?.startsWith("blob:")) revokeImagePreview(monoPreviewUrl);
        setMonoPreviewUrl(finalMonoUrl);
        setMonoPendingBlob(null);
      } else if (!monoPreviewUrl && monoLogoUrl) {
        const oldMono = extractFilePathFromUrl(monoLogoUrl, "logos");
        if (oldMono) await supabase.storage.from("logos").remove([oldMono]);
        finalMonoUrl = undefined;
      }

      // Atualiza o time com a URL final do logo
      if (editId && existingTeam) {
        await updateTeam(editId, { ...teamData, logo: finalLogoUrl, monoLogo: finalMonoUrl });
        toast.success(`"${teamData.name}" atualizado!`);
      } else {
        // Time já foi criado acima, agora atualiza com o logo
        await updateTeam(teamId, { logo: finalLogoUrl, monoLogo: finalMonoUrl });
        toast.success(`"${teamData.name}" criado!`);
      }
      navigate("/teams");
    } catch (err: any) {
      const msg = err?.message || err?.error_description || "Erro desconhecido";
      toast.error(`Erro ao salvar o time: ${msg}`);
      console.error("[CreateTeam] save error:", err);
    } finally {
      setUploading(false);
    }
  };

  if (editId && loading) {
    return (
      <PageContainer width="estreita" className="space-y-6">
        <div className="h-4 w-20 bg-muted animate-pulse rounded" />
        <div className="h-8 w-48 bg-muted animate-pulse rounded" />
        <div className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-10 bg-muted animate-pulse rounded" />
          ))}
        </div>
      </PageContainer>
    );
  }

  const displayLogo = previewUrl;

  return (
    <PageContainer width="estreita" className="">
      <Button variant="plain" size="plain"
        onClick={() => navigate("/teams")}
        className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        <span className="text-sm">Voltar</span>
      </Button>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <PageHeader className="mb-6" title={<>{editId ? "Editar Time" : "Criar Time"}</>} description={<>
          {editId ? "Atualize as informações do time" : "Preencha as informações do time"}
        </>} />
        

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Logo Upload */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">Escudo</Label>
            <ImageUpload previewUrl={displayLogo} onImageSelected={handleImageSelected} onRemove={handleRemoveLogo} />
          </div>

          {/* Escudo monocromático */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">Escudo monocromático</Label>
            <p className="text-xs text-muted-foreground -mt-1">
              Usado no lugar do escudo normal quando a opção "Escudos monocromáticos" estiver ligada nas configurações.
            </p>
            <ImageUpload
              previewUrl={monoPreviewUrl}
              onImageSelected={handleMonoSelected}
              onRemove={handleRemoveMono}
            />
          </div>

          {/* Name */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">Nome Completo</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Futbol Club Barcelona"
              className="surface-item border-border"
              required
            />
          </div>

          {/* Short Name */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">Nome Curto</Label>
              <Input
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="Ex: Barcelona"
                className="surface-item border-border"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">Abreviação</Label>
              <Input
                value={abbreviation}
                onChange={(e) => setAbbreviation(e.target.value.toUpperCase().slice(0, 4))}
                placeholder="BAR"
                maxLength={4}
                className="surface-item border-border uppercase"
              />
            </div>
          </div>

          {/* Founding Year */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">Ano de Fundação</Label>
            <Input
              type="number"
              value={foundingYear}
              onChange={(e) => setFoundingYear(e.target.value)}
              placeholder="Ex: 1899"
              className="surface-item border-border"
              min={1800}
              max={2100}
            />
          </div>

          {/* Colors */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">
              Cores <span className="text-muted-foreground font-normal">({colorItems.length}/5)</span>
            </Label>
            <Reorder.Group
              axis="x"
              values={colorItems}
              onReorder={setColorItems}
              className="flex flex-wrap items-center gap-3"
              as="div"
            >
              {colorItems.map((item, i) => (
                <Reorder.Item
                  key={item.id}
                  value={item}
                  as="div"
                  className="flex items-center gap-1.5 cursor-grab active:cursor-grabbing"
                  whileDrag={{ scale: 1.05, zIndex: 10 }}
                >
                  <GripVertical className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <input
                    type="color"
                    value={item.value}
                    onChange={(e) => {
                      const next = [...colorItems];
                      next[i] = { ...next[i], value: e.target.value };
                      setColorItems(next);
                    }}
                    className="w-10 h-10 rounded-lg cursor-pointer border border-border bg-transparent"
                  />
                  <Input
                    value={item.value}
                    onChange={(e) => {
                      const next = [...colorItems];
                      next[i] = { ...next[i], value: e.target.value };
                      setColorItems(next);
                    }}
                    placeholder="#000000"
                    className="surface-item border-border w-24 text-xs font-mono"
                  />
                  {colorItems.length > 1 && (
                    <Button variant="plain" size="plain"
                      type="button"
                      onClick={() => setColorItems(colorItems.filter((_, j) => j !== i))}
                      className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </Reorder.Item>
              ))}
              {colorItems.length < 5 && (
                <Button variant="plain" size="plain"
                  type="button"
                  onClick={() => setColorItems([...colorItems, { id: crypto.randomUUID(), value: "#888888" }])}
                  className="w-10 h-10 rounded-lg border-2 border-dashed border-border flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              )}
            </Reorder.Group>
          </div>

          {/* Rate */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">
              Rate <span className="text-muted-foreground font-normal">(0.01 – 9.99)</span>
            </Label>
            <Input
              type="number"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              step="0.01"
              min="0.01"
              max="9.99"
              className="surface-item border-border w-32 font-mono"
            />
          </div>

          <Button
            type="submit"
            disabled={uploading}
            className="w-full font-display font-semibold text-base h-12 skin-action surface-primary text-primary-foreground hover:bg-primary/90 shadow-glow transition-all"
          >
            {uploading ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Enviando...
              </span>
            ) : editId ? (
              "Salvar Alterações"
            ) : (
              "Criar Time"
            )}
          </Button>
        </form>

        {/* Historical Versions - Only show when editing */}
        {editId && existingTeam && (
          <div className="mt-8 pt-6 border-t border-border">
            <TeamHistoryEditor teamId={editId} />
          </div>
        )}
      </motion.div>
    </PageContainer>
  );
}
