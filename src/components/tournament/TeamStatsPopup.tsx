import { useState, useMemo } from "react";
import {
  Shield,
  TrendingUp,
  TrendingDown,
  Minus,
  Swords,
  Users,
  BarChart3,
  Target,
  Award,
  Percent,
  User,
  Download,
} from "lucide-react";
import { Team, Match, Player } from "@/types/tournament";
import { StandingRow } from "@/lib/standings";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildExportPayload, computeAverageRatings, downloadStatsJson, formatAverageRating } from "@/utils/exportStats";
import { toast } from "sonner";

const POSITION_ORDER: [RegExp, number][] = [
  [/gol|gk/i, 0],
  [/zag/i, 1],
  [/lateral|^ld$|^le$/i, 2],
  [/vol/i, 3],
  [/meia|^mc$|^mei$/i, 4],
  [/meia.?atac|^mo$/i, 5],
  [/ponta|^pd$|^pe$/i, 6],
  [/segundo.?atac|^sa$/i, 7],
  [/atac|^ata$|^ca$/i, 8],
];

const positionRank = (pos?: string | null): number => {
  if (!pos) return 99;
  for (const [regex, rank] of POSITION_ORDER) {
    if (regex.test(pos)) return rank;
  }
  return 50;
};

interface TeamStatsPopupProps {
  open: boolean;
  onClose: () => void;
  team: Team | undefined;
  standing: StandingRow | undefined;
  matches: Match[];
  allTeams: Team[];
  allStandings?: StandingRow[];
  allPlayers?: Player[];
  year?: number;
}

export default function TeamStatsPopup({
  open,
  onClose,
  team,
  standing,
  matches,
  allTeams,
  allStandings = [],
  allPlayers = [],
  year,
}: TeamStatsPopupProps) {
  const [activeTab, setActiveTab] = useState<"overview" | "h2h" | "compare" | "individual">("overview");
  const [h2hTeamId, setH2hTeamId] = useState<string | null>(null);
  const [compareTeamIds, setCompareTeamIds] = useState<string[]>([]);

  const teamId = team?.id;

  const teamMatches = useMemo(() => {
    if (!teamId) return [];
    return matches.filter((m) => m.played && (m.homeTeamId === teamId || m.awayTeamId === teamId));
  }, [matches, teamId]);

  const wins = useMemo(() => {
    if (!teamId) return [];
    return teamMatches.filter((m) => {
      const isHome = m.homeTeamId === teamId;
      return isHome ? m.homeScore > m.awayScore : m.awayScore > m.homeScore;
    });
  }, [teamMatches, teamId]);

  const draws = useMemo(() => teamMatches.filter((m) => m.homeScore === m.awayScore), [teamMatches]);

  const losses = useMemo(() => {
    if (!teamId) return [];
    return teamMatches.filter((m) => {
      const isHome = m.homeTeamId === teamId;
      return isHome ? m.homeScore < m.awayScore : m.awayScore < m.homeScore;
    });
  }, [teamMatches, teamId]);

  const opponents = useMemo(() => {
    if (!teamId) return [];
    const oppIds = new Set<string>();
    teamMatches.forEach((m) => {
      oppIds.add(m.homeTeamId === teamId ? m.awayTeamId : m.homeTeamId);
    });
    return Array.from(oppIds)
      .map((id) => allTeams.find((t) => t.id === id))
      .filter(Boolean) as Team[];
  }, [teamMatches, teamId, allTeams]);

  const h2hData = useMemo(() => {
    if (!h2hTeamId || !teamId) return null;
    const h2hMatches = teamMatches.filter((m) => m.homeTeamId === h2hTeamId || m.awayTeamId === h2hTeamId);
    let w = 0,
      d = 0,
      l = 0,
      gf = 0,
      ga = 0;
    h2hMatches.forEach((m) => {
      const isHome = m.homeTeamId === teamId;
      const tg = isHome ? m.homeScore : m.awayScore;
      const og = isHome ? m.awayScore : m.homeScore;
      gf += tg;
      ga += og;
      if (tg > og) w++;
      else if (tg === og) d++;
      else l++;
    });
    return { matches: h2hMatches, wins: w, draws: d, losses: l, goalsFor: gf, goalsAgainst: ga };
  }, [h2hTeamId, teamMatches, teamId]);

  const compareData = useMemo(() => {
    if (compareTeamIds.length === 0) return [];
    const emptyStanding: StandingRow = {
      teamId: "",
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      yellowCards: 0,
      redCards: 0,
    };
    return compareTeamIds
      .map((cid) => ({
        team: allTeams.find((t) => t.id === cid),
        standing: allStandings.find((s) => s.teamId === cid) || { ...emptyStanding, teamId: cid },
      }))
      .filter((c) => c.team) as { team: Team; standing: StandingRow }[];
  }, [compareTeamIds, allStandings, allTeams]);

  if (!team || !standing) return null;

  const getOpponent = (m: Match) => {
    const oppId = m.homeTeamId === team.id ? m.awayTeamId : m.homeTeamId;
    return allTeams.find((t) => t.id === oppId);
  };

  const getScore = (m: Match) => {
    const isHome = m.homeTeamId === team.id;
    return isHome ? `${m.homeScore}–${m.awayScore}` : `${m.awayScore}–${m.homeScore}`;
  };

  const getResult = (m: Match) => {
    const isHome = m.homeTeamId === team.id;
    const tg = isHome ? m.homeScore : m.awayScore;
    const og = isHome ? m.awayScore : m.homeScore;
    if (tg > og) return "W";
    if (tg < og) return "L";
    return "D";
  };

  const winRate = standing.played > 0 ? (standing.wins / standing.played) * 100 : 0;
  const maxPoints = standing.played * 3;
  const pointsRate = maxPoints > 0 ? (standing.points / maxPoints) * 100 : 0;
  const recentForm = teamMatches.slice(-5).map(getResult);
  const h2hTeam = h2hTeamId ? allTeams.find((t) => t.id === h2hTeamId) : null;
  const position = allStandings.findIndex((s) => s.teamId === team.id) + 1;

  const toggleCompareTeam = (tid: string) => {
    setCompareTeamIds((prev) => (prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid]));
  };

  const teamColors = team.colors || [];
  const primaryColor = teamColors[0] || "hsl(var(--primary))";

  const tabs = [
    { id: "overview" as const, label: "Visão Geral", icon: BarChart3 },
    { id: "h2h" as const, label: "H2H", icon: Swords },
    { id: "compare" as const, label: "Comparar", icon: Users },
    { id: "individual" as const, label: "Estatísticas Individuais", icon: User },
  ];

  const StatBar = ({ value, max, color = "surface-primary" }: { value: number; max: number; color?: string }) => {
    const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
    return (
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      </div>
    );
  };

  const renderMatchResult = (m: Match) => {
    const opp = getOpponent(m);
    const result = getResult(m);
    const resultColor = result === "W" ? "bg-result-win" : result === "D" ? "bg-result-draw" : "bg-result-loss";
    const resultLabel = result === "W" ? "V" : result === "D" ? "E" : "D";
    return (
      <div key={m.id} className="flex items-center gap-2 py-1.5 px-2 rounded-lg surface-item">
        <div
          className={`w-5 h-5 rounded ${resultColor} text-status-foreground text-[10px] font-bold flex items-center justify-center shrink-0`}
        >
          {resultLabel}
        </div>
        <div className="w-5 h-5 shrink-0 flex items-center justify-center">
          {opp?.logo ? (
            <img src={opp.logo} alt="" className="w-5 h-5 object-contain" />
          ) : (
            <Shield className="w-3.5 h-3.5 text-muted-foreground" />
          )}
        </div>
        <span className="text-xs text-foreground truncate flex-1">{opp?.shortName || opp?.name || "—"}</span>
        <span className="text-xs font-mono font-bold text-foreground">{getScore(m)}</span>
        <span className="text-[9px] text-muted-foreground">{m.homeTeamId === team.id ? "C" : "F"}</span>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={`p-0 gap-0 overflow-hidden rounded-2xl   ${
          activeTab === "individual" ? "max-w-4xl" : "max-w-md"
        }`}
      >
        {/* Hero Header */}
        <div
          className="relative px-5 pt-5 pb-4"
          style={{
            background: `linear-gradient(135deg, ${primaryColor}22 0%, transparent 60%)`,
          }}
        >
          <div className="flex items-start gap-3">
            <div className="w-14 h-14 rounded-2xl bg-background/80 backdrop-blur border border-border/50 flex items-center justify-center shrink-0 shadow-sm">
              {team.logo ? (
                <img src={team.logo} alt="" className="w-11 h-11 object-contain" />
              ) : (
                <Shield className="w-7 h-7 text-muted-foreground" />
              )}
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <h2 className="text-lg font-bold text-foreground truncate leading-tight">{team.name}</h2>
              <div className="flex items-center gap-2 mt-1">
                {position > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-primary/10 text-primary">
                    {position}º
                  </span>
                )}
                <span className="text-xs text-muted-foreground">
                  {standing.points} pts • {standing.played} jogos
                </span>
              </div>
            </div>
          </div>

          {/* Recent form */}
          {recentForm.length > 0 && (
            <div className="flex items-center gap-1 mt-3">
              <span className="text-[10px] text-muted-foreground mr-1">Forma:</span>
              {recentForm.map((r, i) => (
                <div
                  key={i}
                  className={`w-5 h-5 rounded-md text-[10px] font-bold flex items-center justify-center text-status-foreground ${
                    r === "W" ? "bg-result-win" : r === "D" ? "bg-result-draw" : "bg-result-loss"
                  }`}
                >
                  {r === "W" ? "V" : r === "D" ? "E" : "D"}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border">
          {tabs.map((tab) => (
            <Button variant="plain" size="plain"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-medium transition-colors relative whitespace-nowrap ${
                activeTab === tab.id ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
              {activeTab === tab.id && (
                <div className="absolute bottom-0 left-1/4 right-1/4 h-0.5 surface-primary rounded-full" />
              )}
            </Button>
          ))}
        </div>

        {/* Content */}
        <div className="p-4 max-h-[55vh] overflow-y-auto">
          {/* Overview Tab */}
          {activeTab === "overview" && (
            <div className="space-y-4">
              {/* Key stats grid */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: "V", value: standing.wins, color: "text-success" },
                  { label: "E", value: standing.draws, color: "text-warning" },
                  { label: "D", value: standing.losses, color: "text-destructive" },
                  {
                    label: "SG",
                    value: standing.goalDifference,
                    color:
                      standing.goalDifference > 0
                        ? "text-success"
                        : standing.goalDifference < 0
                          ? "text-destructive"
                          : "text-muted-foreground",
                    prefix: standing.goalDifference > 0 ? "+" : "",
                  },
                ].map((s) => (
                  <div key={s.label} className="text-center py-2.5 rounded-xl surface-item">
                    <p className={`text-lg font-bold ${s.color}`}>
                      {(s as any).prefix || ""}
                      {s.value}
                    </p>
                    <p className="text-[9px] text-muted-foreground uppercase tracking-wider font-medium">{s.label}</p>
                  </div>
                ))}
              </div>

              {/* Performance bars */}
              <div className="space-y-3 px-1">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Percent className="w-3 h-3" /> Aproveitamento
                    </span>
                    <span className="font-bold text-primary">{pointsRate.toFixed(0)}%</span>
                  </div>
                  <StatBar value={pointsRate} max={100} />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Award className="w-3 h-3" /> Vitórias
                    </span>
                    <span className="font-bold text-success">{winRate.toFixed(0)}%</span>
                  </div>
                  <StatBar value={winRate} max={100} color="bg-success" />
                </div>
              </div>

              {/* Goals */}
              <div className="flex gap-1.5">
                <div className="flex-1 text-center py-2 rounded-xl surface-item">
                  <div className="flex items-center justify-center gap-1">
                    <Target className="w-3 h-3 text-success" />
                    <span className="text-sm font-bold text-foreground">{standing.goalsFor}</span>
                  </div>
                  <p className="text-[9px] text-muted-foreground uppercase mt-0.5">Gols Pró</p>
                </div>
                <div className="flex-1 text-center py-2 rounded-xl surface-item">
                  <div className="flex items-center justify-center gap-1">
                    <Target className="w-3 h-3 text-destructive" />
                    <span className="text-sm font-bold text-foreground">{standing.goalsAgainst}</span>
                  </div>
                  <p className="text-[9px] text-muted-foreground uppercase mt-0.5">Gols Contra</p>
                </div>
                <div className="flex-1 text-center py-2 rounded-xl surface-item">
                  <span className="text-sm font-bold text-foreground">
                    {standing.played > 0 ? (standing.goalsFor / standing.played).toFixed(1) : "0.0"}
                  </span>
                  <p className="text-[9px] text-muted-foreground uppercase mt-0.5">Média/Jogo</p>
                </div>
              </div>

              {/* Match history by category */}
              <div className="space-y-1.5">
                {[
                  { label: "Vitórias", list: wins, icon: TrendingUp, color: "text-success" },
                  { label: "Empates", list: draws, icon: Minus, color: "text-warning" },
                  { label: "Derrotas", list: losses, icon: TrendingDown, color: "text-destructive" },
                ].map(({ label, list, icon: Icon, color }) => (
                  <details key={label} className="group">
                    <summary
                      className={`flex items-center gap-2 cursor-pointer text-xs font-semibold ${color} py-1.5 px-1`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>
                        {label} ({list.length})
                      </span>
                    </summary>
                    <div className="mt-1 space-y-0.5 max-h-32 overflow-y-auto">
                      {list.length === 0 ? (
                        <p className="text-xs text-muted-foreground italic px-2 py-2">Nenhuma</p>
                      ) : (
                        list.map(renderMatchResult)
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )}

          {/* H2H Tab */}
          {activeTab === "h2h" && (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-muted-foreground mb-2">Selecione um adversário:</p>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {opponents.map((opp) => (
                    <Button variant="plain" size="plain"
                      key={opp.id}
                      onClick={() => setH2hTeamId(opp.id)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs border transition-all ${
                        h2hTeamId === opp.id
                          ? "border-primary bg-primary/10 text-primary shadow-sm"
                          : "border-border surface-item text-foreground hover:border-primary/40"
                      }`}
                    >
                      <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                        {opp.logo ? (
                          <img src={opp.logo} alt="" className="w-4 h-4 object-contain" />
                        ) : (
                          <Shield className="w-3 h-3 text-muted-foreground" />
                        )}
                      </div>
                      {opp.shortName || opp.name}
                    </Button>
                  ))}
                </div>
              </div>

              {h2hData && h2hTeam && (
                <div className="space-y-3">
                  {/* VS header */}
                  <div className="flex items-center justify-center gap-5 py-3">
                    <div className="flex flex-col items-center gap-1">
                      <div className="w-10 h-10 rounded-xl surface-item flex items-center justify-center">
                        {team.logo ? (
                          <img src={team.logo} alt="" className="w-8 h-8 object-contain" />
                        ) : (
                          <Shield className="w-5 h-5 text-muted-foreground" />
                        )}
                      </div>
                      <span className="text-[10px] font-bold text-foreground">
                        {team.shortName || team.abbreviation}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold text-success">{h2hData.wins}</span>
                      <span className="text-lg text-muted-foreground">-</span>
                      <span className="text-sm font-bold text-warning">{h2hData.draws}</span>
                      <span className="text-lg text-muted-foreground">-</span>
                      <span className="text-2xl font-bold text-destructive">{h2hData.losses}</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <div className="w-10 h-10 rounded-xl surface-item flex items-center justify-center">
                        {h2hTeam.logo ? (
                          <img src={h2hTeam.logo} alt="" className="w-8 h-8 object-contain" />
                        ) : (
                          <Shield className="w-5 h-5 text-muted-foreground" />
                        )}
                      </div>
                      <span className="text-[10px] font-bold text-foreground">
                        {h2hTeam.shortName || h2hTeam.abbreviation}
                      </span>
                    </div>
                  </div>

                  {/* H2H Stats */}
                  <div className="flex gap-1.5">
                    <div className="flex-1 text-center py-2 rounded-xl surface-item">
                      <p className="text-sm font-bold text-foreground">{h2hData.goalsFor}</p>
                      <p className="text-[9px] text-muted-foreground uppercase">Gols</p>
                    </div>
                    <div className="flex-1 text-center py-2 rounded-xl surface-item">
                      <p className="text-sm font-bold text-foreground">{h2hData.goalsAgainst}</p>
                      <p className="text-[9px] text-muted-foreground uppercase">Sofridos</p>
                    </div>
                    <div className="flex-1 text-center py-2 rounded-xl surface-item">
                      <p className="text-sm font-bold text-foreground">{h2hData.matches.length}</p>
                      <p className="text-[9px] text-muted-foreground uppercase">Jogos</p>
                    </div>
                  </div>

                  {/* Match list */}
                  <div className="space-y-0.5 max-h-36 overflow-y-auto">{h2hData.matches.map(renderMatchResult)}</div>
                </div>
              )}

              {!h2hTeamId && opponents.length === 0 && (
                <p className="text-xs text-muted-foreground italic text-center py-6">Nenhum jogo disputado ainda</p>
              )}
            </div>
          )}

          {/* Compare Tab */}
          {activeTab === "compare" && (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-muted-foreground mb-2">Selecione times para comparar:</p>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {allTeams
                    .filter((t) => t.id !== team.id)
                    .map((t) => {
                      const isSelected = compareTeamIds.includes(t.id);
                      return (
                        <Button variant="plain" size="plain"
                          key={t.id}
                          onClick={() => toggleCompareTeam(t.id)}
                          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs border transition-all ${
                            isSelected
                              ? "border-primary bg-primary/10 text-primary shadow-sm"
                              : "border-border surface-item text-foreground hover:border-primary/40"
                          }`}
                        >
                          <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                            {t.logo ? (
                              <img src={t.logo} alt="" className="w-4 h-4 object-contain" />
                            ) : (
                              <Shield className="w-3 h-3 text-muted-foreground" />
                            )}
                          </div>
                          {t.shortName || t.name}
                        </Button>
                      );
                    })}
                </div>
              </div>

              {compareData.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="surface-item text-muted-foreground">
                        <th className="text-left py-2 px-2.5 font-medium">Time</th>
                        <th className="text-center py-2 px-1 font-medium">P</th>
                        <th className="text-center py-2 px-1 font-medium">J</th>
                        <th className="text-center py-2 px-1 font-medium">V</th>
                        <th className="text-center py-2 px-1 font-medium">E</th>
                        <th className="text-center py-2 px-1 font-medium">D</th>
                        <th className="text-center py-2 px-1 font-medium">GP</th>
                        <th className="text-center py-2 px-1 font-medium">GC</th>
                        <th className="text-center py-2 px-1 font-medium">SG</th>
                        <th className="text-center py-2 px-1 font-medium">%</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[{ team, standing }, ...compareData].map(({ team: ct, standing: cs }) => {
                        if (!ct || !cs) return null;
                        const isMain = ct.id === team.id;
                        const rate = cs.played > 0 ? ((cs.points / (cs.played * 3)) * 100).toFixed(0) : "0";
                        return (
                          <tr key={ct.id} className={`border-t border-border/50 ${isMain ? "bg-primary/5" : ""}`}>
                            <td className="py-2 px-2.5">
                              <div className="flex items-center gap-1.5">
                                <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                  {ct.logo ? (
                                    <img src={ct.logo} alt="" className="w-4 h-4 object-contain" />
                                  ) : (
                                    <Shield className="w-3 h-3 text-muted-foreground" />
                                  )}
                                </div>
                                <span className={`truncate text-foreground ${isMain ? "font-bold" : ""}`}>
                                  {ct.shortName || ct.name}
                                </span>
                              </div>
                            </td>
                            <td className="text-center py-2 px-1 font-bold text-foreground">{cs.points}</td>
                            <td className="text-center py-2 px-1 text-muted-foreground">{cs.played}</td>
                            <td className="text-center py-2 px-1 text-success font-medium">{cs.wins}</td>
                            <td className="text-center py-2 px-1 text-warning font-medium">{cs.draws}</td>
                            <td className="text-center py-2 px-1 text-destructive font-medium">{cs.losses}</td>
                            <td className="text-center py-2 px-1 text-muted-foreground">{cs.goalsFor}</td>
                            <td className="text-center py-2 px-1 text-muted-foreground">{cs.goalsAgainst}</td>
                            <td className="text-center py-2 px-1 text-muted-foreground">
                              {cs.goalDifference > 0 ? `+${cs.goalDifference}` : cs.goalDifference}
                            </td>
                            <td className="text-center py-2 px-1 text-primary font-bold">{rate}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {compareTeamIds.length === 0 && (
                <p className="text-xs text-muted-foreground italic text-center py-4">
                  Selecione times acima para comparar
                </p>
              )}
            </div>
          )}

          {/* Individual Stats Tab */}
          {activeTab === "individual" && (
            <IndividualStatsTab
              team={team}
              matches={teamMatches}
              allPlayers={allPlayers}
              allTeams={allTeams}
              allMatches={matches}
              year={year ?? new Date().getFullYear()}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Estatísticas individuais — agrega gols, assistências, cartões e jogos
// disputados de cada jogador a partir dos eventos das partidas do time.
// ---------------------------------------------------------------------------

type SortKey = "name" | "matches" | "goals" | "assists" | "yellows" | "reds" | "rating";

function IndividualStatsTab({
  team,
  matches,
  allPlayers,
  allTeams,
  allMatches,
  year,
}: {
  team: Team;
  matches: Match[];
  allPlayers: Player[];
  allTeams: Team[];
  allMatches: Match[];
  year: number;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("goals");
  const [sortAsc, setSortAsc] = useState(false);
  const [exportScope, setExportScope] = useState<string>("all");

  const teamPlayers = useMemo(
    () =>
      allPlayers
        .filter((p) => p.teamId === team.id)
        .sort((a, b) => positionRank(a.position) - positionRank(b.position)),
    [allPlayers, team.id],
  );

  const averageRatings = useMemo(() => computeAverageRatings(team, teamPlayers, matches), [team, teamPlayers, matches]);

  // Times participantes da temporada — derivados das partidas
  const seasonTeams = useMemo(() => {
    const ids = new Set<string>();
    for (const m of allMatches) {
      if (m.homeTeamId) ids.add(m.homeTeamId);
      if (m.awayTeamId) ids.add(m.awayTeamId);
    }
    return allTeams.filter((t) => ids.has(t.id));
  }, [allMatches, allTeams]);

  const handleExport = () => {
    const selectedTeams = exportScope === "all" ? seasonTeams : seasonTeams.filter((t) => t.id === exportScope);
    if (selectedTeams.length === 0) {
      toast.error("Nenhum time disponível para exportar.");
      return;
    }
    const payload = buildExportPayload(
      selectedTeams,
      allPlayers,
      allMatches,
      year,
      exportScope === "all" ? "all" : "team",
    );
    const teamName = exportScope === "all" ? null : (selectedTeams[0]?.name ?? null);
    downloadStatsJson(payload, year, teamName);
    toast.success("Estatísticas exportadas!");
  };

  const stats = useMemo(() => {
    const map = new Map<
      string,
      { matches: Set<string>; goals: number; assists: number; yellows: number; reds: number }
    >();
    const ensure = (id: string) => {
      let s = map.get(id);
      if (!s) {
        s = { matches: new Set(), goals: 0, assists: 0, yellows: 0, reds: 0 };
        map.set(id, s);
      }
      return s;
    };

    for (const m of matches) {
      const lineup = m.homeTeamId === team.id ? m.homeLineup : m.awayLineup;

      if (lineup && lineup.length > 0) {
        for (const pid of lineup) {
          ensure(pid).matches.add(m.id);
        }
      }

      // Substitutos que entraram
      if (m.events) {
        for (const evt of m.events) {
          if (evt.type === "substitution" && evt.teamId === team.id && evt.playerId) {
            ensure(evt.playerId).matches.add(m.id);
          }
        }
      }

      if (!m.events) continue;
      const yellowsInMatch = new Map<string, number>();
      for (const evt of m.events) {
        if (evt.teamId !== team.id) continue;
        if (evt.playerId) {
          const s = ensure(evt.playerId);
          if (evt.type === "goal") s.goals++;
          if (evt.type === "yellow_card") {
            s.yellows++;
            yellowsInMatch.set(evt.playerId, (yellowsInMatch.get(evt.playerId) || 0) + 1);
          }
          if (evt.type === "red_card") s.reds++;
        }
        if (evt.assistId && evt.type === "goal") {
          ensure(evt.assistId).assists++;
        }
      }
      for (const [pid, count] of yellowsInMatch) {
        if (count >= 2) ensure(pid).reds++;
      }
    }
    return map;
  }, [matches, team.id, teamPlayers]);

  const rows = useMemo(() => {
    return teamPlayers.map((p) => {
      const s = stats.get(p.id);
      return {
        player: p,
        matches: s?.matches.size ?? 0,
        goals: s?.goals ?? 0,
        assists: s?.assists ?? 0,
        yellows: s?.yellows ?? 0,
        reds: s?.reds ?? 0,
        rating: averageRatings[p.id] ?? null,
      };
    });
  }, [teamPlayers, stats, averageRatings]);

  const sortedRows = useMemo(() => {
    const arr = [...rows];
    arr.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "name":
          cmp = a.player.name.localeCompare(b.player.name);
          break;
        case "matches":
          cmp = a.matches - b.matches;
          break;
        case "goals":
          cmp = a.goals - b.goals;
          break;
        case "assists":
          cmp = a.assists - b.assists;
          break;
        case "yellows":
          cmp = a.yellows - b.yellows;
          break;
        case "reds":
          cmp = a.reds - b.reds;
          break;
        case "rating": {
          // N/A é tratado como o menor valor possível
          const ar = a.rating ?? -Infinity;
          const br = b.rating ?? -Infinity;
          cmp = ar - br;
          break;
        }
      }
      if (cmp === 0) cmp = positionRank(a.player.position) - positionRank(b.player.position);
      return sortAsc ? cmp : -cmp;
    });
    return arr;
  }, [rows, sortKey, sortAsc]);

  const toggleSort = (k: SortKey) => {
    if (k === sortKey) setSortAsc((v) => !v);
    else {
      setSortKey(k);
      setSortAsc(k === "name");
    }
  };

  if (teamPlayers.length === 0) {
    return (
      <p className="text-xs text-muted-foreground italic text-center py-8">Nenhum jogador cadastrado para este time.</p>
    );
  }

  const SortHeader = ({ k, label, className = "" }: { k: SortKey; label: string; className?: string }) => (
    <th
      onClick={() => toggleSort(k)}
      className={`py-2 px-2 font-medium cursor-pointer hover:text-foreground transition-colors ${className}`}
    >
      {label}
      {sortKey === k && <span className="ml-0.5 text-primary">{sortAsc ? "↑" : "↓"}</span>}
    </th>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {teamPlayers.length} jogadores · {matches.length} jogos disputados pelo time
        </p>
        <div className="flex items-center gap-2">
          <Select value={exportScope} onValueChange={setExportScope}>
            <SelectTrigger className="h-8 text-xs w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Clubes</SelectItem>
              {seasonTeams.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={handleExport} className="h-8 gap-1.5 text-xs">
            <Download className="w-3.5 h-3.5" />
            Exportar Estatísticas
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-xs">
          <thead>
            <tr className="surface-item text-muted-foreground">
              <SortHeader k="name" label="Jogador" className="text-left" />
              <th className="py-2 px-2 font-medium text-left">Posição</th>
              <SortHeader k="matches" label="J" className="text-center w-12" />
              <SortHeader k="goals" label="G" className="text-center w-12" />
              <SortHeader k="assists" label="A" className="text-center w-12" />
              <SortHeader k="yellows" label="CA" className="text-center w-12" />
              <SortHeader k="reds" label="CV" className="text-center w-12" />
              <SortHeader k="rating" label="NM" className="text-center w-14" />
            </tr>
          </thead>
          <tbody>
            {sortedRows.map(({ player, matches: j, goals, assists, yellows, reds, rating }) => (
              <tr key={player.id} className="border-t border-border/50">
                <td className="py-2 px-2">
                  <div className="flex items-center gap-2">
                    {player.photoUrl ? (
                      <img src={player.photoUrl} alt="" className="w-6 h-6 rounded-full object-cover" />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center">
                        <User className="w-3 h-3 text-muted-foreground" />
                      </div>
                    )}
                    <span className="text-foreground font-medium truncate">{player.name}</span>
                    {player.shirtNumber != null && (
                      <span className="text-[10px] font-mono text-muted-foreground">#{player.shirtNumber}</span>
                    )}
                  </div>
                </td>
                <td className="py-2 px-2 text-muted-foreground truncate">{player.position || "—"}</td>
                <td className="py-2 px-2 text-center text-muted-foreground">{j}</td>
                <td
                  className={`py-2 px-2 text-center font-bold ${goals > 0 ? "text-primary" : "text-muted-foreground"}`}
                >
                  {goals}
                </td>
                <td
                  className={`py-2 px-2 text-center font-medium ${assists > 0 ? "text-foreground" : "text-muted-foreground"}`}
                >
                  {assists}
                </td>
                <td
                  className={`py-2 px-2 text-center ${yellows > 0 ? "text-warning font-medium" : "text-muted-foreground"}`}
                >
                  {yellows}
                </td>
                <td
                  className={`py-2 px-2 text-center ${reds > 0 ? "text-destructive font-medium" : "text-muted-foreground"}`}
                >
                  {reds}
                </td>
                <td className="py-2 px-2 text-center">
                  <span
                    className={`px-2 py-0.5 rounded border-2 font-bold ${
                      rating == null
                        ? "text-rating-none border-rating-none bg-transparent"
                        : rating >= 9.0
                          ? "text-rating-excellent border-rating-excellent bg-transparent"
                          : rating >= 8.0
                            ? "text-rating-great border-rating-great bg-transparent"
                            : rating >= 7.0
                              ? "text-rating-good border-rating-good bg-transparent"
                              : rating >= 6.5
                                ? "text-rating-average border-rating-average bg-transparent"
                                : rating >= 6.0
                                  ? "text-rating-low border-rating-low bg-transparent"
                                  : "text-rating-poor border-rating-poor bg-transparent"
                    }`}
                  >
                    {formatAverageRating(rating)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
