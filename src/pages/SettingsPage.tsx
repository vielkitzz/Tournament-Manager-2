import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/PageHeader";
import { PageContainer } from "@/components/PageContainer";
import { motion } from "framer-motion";
import { Settings as SettingsIcon, Moon, Sun, LogOut, User, Database, Palette } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/hooks/useAuth";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import ExportDialog from "@/components/ExportDialog";
import ImportDialog from "@/components/ImportDialog";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useTournamentStore } from "@/store/tournamentStore";
import { useMonoLogos } from "@/hooks/useMonoLogos";

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { monoEnabled, setMonoEnabled } = useMonoLogos();
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipeWord, setWipeWord] = useState("");
  const [wiping, setWiping] = useState(false);

  const handleWipeAll = async () => {
    setWiping(true);
    try {
      const s = useTournamentStore.getState();
      for (const p of [...s.players]) await s.removePlayer(p.id);
      for (const t of [...s.tournaments]) await s.removeTournament(t.id);
      for (const t of [...s.teams]) await s.removeTeam(t.id);
      toast.success("Todos os dados foram apagados");
      setWipeOpen(false);
      setWipeWord("");
    } catch {
      toast.error("Não foi possível apagar tudo. Tente novamente.");
    }
    setWiping(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
    toast.success("Você saiu da conta");
  };

  return (
    <PageContainer width="estreita" className="">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div>
            <PageHeader title={<>Configurações</>} description={<>Personalize sua experiência no app</>} />
            
          </div>
        </div>

        <div className="space-y-6">
          {/* Conta */}
          <section className="rounded-xl border border-border surface-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <User className="w-4 h-4 text-muted-foreground" />
              <h2 className="text-sm font-bold text-foreground uppercase tracking-wider">Conta</h2>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-foreground">{user?.email || "Conta anônima"}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {user?.email ? "Usuário autenticado" : "Sessão sem e-mail vinculado"}
                </p>
              </div>
              <Button onClick={handleSignOut} variant="outline" size="sm" className="gap-2">
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </Button>
            </div>
          </section>

          {/* Aparência */}
          <section className="rounded-xl border border-border surface-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Palette className="w-4 h-4 text-muted-foreground" />
              <h2 className="text-sm font-bold text-foreground uppercase tracking-wider">Aparência</h2>
            </div>

            {/* Tema claro/escuro */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-foreground">Tema</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Atualmente em modo {theme === "dark" ? "escuro" : "claro"}
                </p>
              </div>
              <Button onClick={toggleTheme} variant="outline" size="sm" className="gap-2">
                {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === "dark" ? "Modo Claro" : "Modo Escuro"}
              </Button>
            </div>

            {/* Escudos monocromáticos */}
            <div className="mt-5 pt-5 border-t border-border flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-foreground">Escudos monocromáticos</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Quando ligado, os times que tiverem um escudo monocromático cadastrado exibem essa versão.
                </p>
              </div>
              <Button
                onClick={() => setMonoEnabled(!monoEnabled)}
                variant={monoEnabled ? "default" : "outline"}
                size="sm"
              >
                {monoEnabled ? "Ligado" : "Desligado"}
              </Button>
            </div>

            <div className="mt-5 pt-5 border-t border-border">
              <p className="text-sm">Skins</p>
              <p className="text-xs text-muted-foreground mt-1 mb-3">Personalize cores, estilos, fontes e logo no estúdio de skins.</p>
              <Button asChild variant="outline"><Link to="/skins">Abrir estúdio de skins</Link></Button>
            </div>
          </section>

          {/* Dados */}
          <section className="rounded-xl border border-border surface-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Database className="w-4 h-4 text-muted-foreground" />
              <h2 className="text-sm font-bold text-foreground uppercase tracking-wider">Dados</h2>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-foreground">Exportar dados</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Faça backup de competições, times e elencos em JSON
                  </p>
                </div>
                <ExportDialog
                  trigger={
                    <Button variant="outline" size="sm">
                      Exportar
                    </Button>
                  }
                />
              </div>
              <div className="h-px bg-border" />
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-foreground">Importar dados</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Restaure um backup anterior do app</p>
                </div>
                <ImportDialog
                  trigger={
                    <Button variant="outline" size="sm">
                      Importar
                    </Button>
                  }
                />
              </div>
            </div>
          </section>

          {/* Zona de risco */}
          <section className="rounded-xl border border-destructive/40 surface-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Trash2 className="w-4 h-4 text-destructive" />
              <h2 className="text-sm font-bold text-destructive uppercase tracking-wider">Zona de risco</h2>
            </div>
            <p className="text-sm text-foreground">Apagar tudo</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Remove todos os times, competições e jogadores salvos. Não há backup automático — exporte antes.
            </p>
            {!wipeOpen ? (
              <Button variant="destructive" size="sm" className="mt-3" onClick={() => setWipeOpen(true)}>
                Apagar tudo
              </Button>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Digite <span className="font-bold text-foreground">APAGAR</span> para liberar o botão.
                </p>
                <Input
                  value={wipeWord}
                  onChange={(e) => setWipeWord(e.target.value)}
                  placeholder="APAGAR"
                  className="w-full max-w-[220px] rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-destructive/40"
                />
                <div className="flex gap-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={wipeWord.trim().toUpperCase() !== "APAGAR" || wiping}
                    onClick={handleWipeAll}
                  >
                    {wiping ? "Apagando..." : "Confirmar exclusão"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={wiping}
                    onClick={() => {
                      setWipeOpen(false);
                      setWipeWord("");
                    }}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
      </motion.div>
    </PageContainer>
  );
}
