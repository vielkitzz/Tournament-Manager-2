import { Button } from "@/components/ui/button";
import { NavLink, useNavigate, Link } from "react-router-dom";
import {
  Trophy,
  PlusCircle,
  Shield,
  LogOut,
  Download,
  Upload,
  Share2,
  Swords,
  LayoutDashboard,
  Moon,
  Sun,
  Users,
  Settings,
  Flame,
  BarChart3,
  Palette,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useTheme } from "@/hooks/useTheme";
import appLogoDark from "@/assets/logo.svg";
import appLogoLight from "@/assets/logo-light.png";
import ExportDialog from "@/components/ExportDialog";
import ImportDialog from "@/components/ImportDialog";
import { useSkin } from "@/hooks/useSkin";

const navSections = [
  {
    label: "INÍCIO",
    items: [{ to: "/", icon: LayoutDashboard, label: "Dashboard", end: false }],
  },
  {
    label: "NAVEGAR",
    items: [
      { to: "/competitions", icon: Trophy, label: "Competições", end: false },
      { to: "/stats", icon: BarChart3, label: "Estatísticas", end: false },
      { to: "/teams", icon: Shield, label: "Times", end: false },
      { to: "/squads", icon: Users, label: "Elencos", end: false },
      { to: "/publish", icon: Share2, label: "Publicar", end: false },
      { to: "/friendly", icon: Swords, label: "Amistoso", end: false },
      { to: "/classics", icon: Flame, label: "Clássicos", end: false },
    ],
  },
  {
    label: "CRIAR",
    items: [
      { to: "/tournament/create", icon: PlusCircle, label: "Nova Competição", end: false },
      { to: "/teams/create", icon: PlusCircle, label: "Novo Time", end: false },
    ],
  },
  {
    label: "SISTEMA",
    items: [{ to: "/skins", icon: Palette, label: "Skins", end: false }, { to: "/settings", icon: Settings, label: "Configurações", end: false }],
  },
];

interface AppSidebarProps {
  onNavigate?: () => void;
}

export default function AppSidebar({ onNavigate }: AppSidebarProps) {
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { activeSkin } = useSkin();
  const appLogo = activeSkin.logoUrl ?? (theme === "light" ? appLogoLight : appLogoDark);

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
    toast.success("Você saiu da conta");
  };

  const linkClasses = (isActive: boolean) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all duration-150 ${
      isActive
        ? "bg-primary/10 text-primary border border-primary/20"
        : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/60"
    }`;

  const actionBtnClasses =
    "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/60 transition-all duration-150";

  const dashboardItem = navSections[0].items[0];

  return (
    <aside data-sidebar="sidebar" aria-label="Menu principal" className="w-60 h-screen text-sidebar-foreground border-r border-sidebar-border flex flex-col overflow-y-auto">
      {/* Logo */}
      <div className="px-5 pt-6 pb-6 flex items-center gap-2.5">
        <Link to="/" onClick={onNavigate}>
          <img
            src={appLogo}
            alt="TM2"
            className="h-8 object-contain cursor-pointer hover:opacity-80 transition-opacity"
          />
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 space-y-5 overflow-y-auto">
        {navSections.map((section) => (
          <div key={section.label}>
            <p className="text-[10px] font-bold text-sidebar-foreground/70 uppercase tracking-[0.15em] mb-1.5 px-3">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) => linkClasses(isActive)}
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}

        {/* Dados */}
        <div>
          <p className="text-[10px] font-bold text-sidebar-foreground/70 uppercase tracking-[0.15em] mb-1.5 px-3">
            DADOS
          </p>
          <div className="space-y-0.5">
            <ExportDialog
              trigger={
                <Button variant="plain" size="plain" className={actionBtnClasses}>
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Exportar</span>
                </Button>
              }
            />
            <ImportDialog
              trigger={
                <Button variant="plain" size="plain" className={actionBtnClasses}>
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>Importar</span>
                </Button>
              }
            />
          </div>
        </div>
      </nav>

      {/* Footer */}
      <div className="p-3 mx-3 mb-3 rounded-lg surface-item space-y-2">
        {/* Theme toggle */}
        <Button variant="plain" size="plain"
          onClick={toggleTheme}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md text-[11px] font-medium text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/60 transition-colors"
        >
          {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {theme === "dark" ? "Modo Claro" : "Modo Escuro"}
        </Button>
        {user && (
          <p className="text-[11px] text-muted-foreground text-center truncate px-1">{user.email || "Conta anônima"}</p>
        )}
        <Button variant="plain" size="plain"
          onClick={handleSignOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md text-[11px] font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sair
        </Button>
      </div>
    </aside>
  );
}
