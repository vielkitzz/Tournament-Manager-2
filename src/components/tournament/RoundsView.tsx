import { useState, useEffect, useRef } from "react";
import { Match, Team, Tournament, Player } from "@/types/tournament";
import { Shield, ChevronLeft, ChevronRight, Trophy, CheckCircle, Play, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  simulateFullMatch,
  generateMatchStats,
  generateMinuteByMinuteEvents,
  getSuspendedPlayerIds,
} from "@/lib/simulation";
import { effectiveMatchRate } from "@/lib/playerSkill";
import { fetchTeamLineups, pickStartingXIWithSubs } from "@/lib/solaraLineups";
import MatchPopup from "./MatchPopup";
import ScreenshotButton from "@/components/ScreenshotButton";
import { useRivalries } from "@/hooks/useRivalries";

interface RoundsViewProps {
  tournament: Tournament;
  teams: Team[];
  players?: Player[];
  onUpdateMatch: (match: Match) => void;
  onBatchUpdateMatches?: (matches: Match[]) => void;
  onGenerateRounds?: () => void;
  onFinalize?: () => void;
  onResetDraw?: () => void;
}

export default function RoundsView({
  tournament,
  teams,
  players,
  onUpdateMatch,
  onBatchUpdateMatches,
  onFinalize,
  onResetDraw,
}: RoundsViewProps) {
  const { getLevel } = useRivalries();
  const matches = tournament.matches;
  const totalRounds = matches.length > 0 ? Math.max(...matches.map((m) => m.round)) : 0;
  const lastPlayedRound = matches.length > 0 ? Math.max(...matches.filter((m) => m.played).map((m) => m.round), 1) : 1;
  const [currentRound, setCurrentRound] = useState(lastPlayedRound);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const roundsRef = useRef<HTMLDivElement>(null);

  if (matches.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-sm text-muted-foreground mb-3">
          {tournament.teamIds.length < 2
            ? `Adicione pelo menos 2 times (${tournament.teamIds.length} adicionados)`
            : "Os jogos serão gerados automaticamente."}
        </p>
      </div>
    );
  }

  const allPlayed = matches.length > 0 && matches.every((m) => m.played);
  const roundMatches = matches.filter((m) => m.round === currentRound);
  const unplayedInRound = roundMatches.filter((m) => !m.played);
  const noneEverPlayed = matches.length > 0 && matches.every((m) => !m.played);

  const getTeam = (id: string) => teams.find((t) => t.id === id);

  const handleSimulateRound = async () => {
    if (unplayedInRound.length === 0) return;
    const allPlayersList = players || [];
    const teamIdsInRound = Array.from(
      new Set(unplayedInRound.flatMap((m) => [m.homeTeamId, m.awayTeamId]).filter(Boolean) as string[]),
    );
    const lineupMap = await fetchTeamLineups(teamIdsInRound);
    const updated = unplayedInRound.map((match) => {
      const home = getTeam(match.homeTeamId);
      const away = getTeam(match.awayTeamId);
      const homeBase = tournament.settings.rateInfluence ? (home?.rate ?? 5) : 5;
      const awayBase = tournament.settings.rateInfluence ? (away?.rate ?? 5) : 5;
      const homeSquad = allPlayersList.filter((p) => p.teamId === match.homeTeamId);
      const awaySquad = allPlayersList.filter((p) => p.teamId === match.awayTeamId);
      const homeRate = tournament.settings.rateInfluence ? effectiveMatchRate(homeBase, homeSquad) : homeBase;
      const awayRate = tournament.settings.rateInfluence ? effectiveMatchRate(awayBase, awaySquad) : awayBase;
      const result = simulateFullMatch(homeRate, awayRate);
      const totalH = result.total[0];
      const totalA = result.total[1];
      const rivalryLevel = getLevel(match.homeTeamId, match.awayTeamId);
      const stats = generateMatchStats(homeRate, awayRate, totalH, totalA, {
        home: result.xg[0],
        away: result.xg[1],
      }, rivalryLevel);

      // Generate events if both teams have enough players
      let events: any[] | undefined;
      let homeLineupIds: string[] | undefined;
      let awayLineupIds: string[] | undefined;
      if (home && away) {
        const homePl = homeSquad;
        const awayPl = awaySquad;
        if (homePl.length >= 11 && awayPl.length >= 11) {
          const suspHome = getSuspendedPlayerIds(tournament.matches, match.round, home.id, tournament.settings);
          const suspAway = getSuspendedPlayerIds(tournament.matches, match.round, away.id, tournament.settings);
          const availHome = pickStartingXIWithSubs(homePl, suspHome, lineupMap.get(home.id) ?? null);
          const availAway = pickStartingXIWithSubs(awayPl, suspAway, lineupMap.get(away.id) ?? null);
          events = generateMinuteByMinuteEvents(
            home,
            away,
            availHome,
            availAway,
            stats,
            totalH,
            totalA,
            { h1: result.h1, h2: result.h2 },
            homePl.filter((p) => !availHome.some((s) => s.id === p.id)), // homeBench
            awayPl.filter((p) => !availAway.some((s) => s.id === p.id)), // awayBench
          );
          homeLineupIds = availHome.map((p) => p.id);
          awayLineupIds = availAway.map((p) => p.id);
        }
      }

      return {
        ...match,
        homeScore: totalH,
        awayScore: totalA,
        homeScoreH1: result.h1[0],
        awayScoreH1: result.h1[1],
        homeScoreH2: result.h2[0],
        awayScoreH2: result.h2[1],
        homeStats: stats.homeStats,
        awayStats: stats.awayStats,
        events,
        homeLineup: homeLineupIds,
        awayLineup: awayLineupIds,
        played: true,
      };
    });
    if (onBatchUpdateMatches) {
      onBatchUpdateMatches(updated);
    } else {
      updated.forEach((m) => onUpdateMatch(m));
    }
  };

  return (
    <div className="space-y-4" ref={roundsRef} data-photo-layout="rounds">
      {tournament.finalized && (
        <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-primary/30 border border-primary/20">
          <Trophy className="w-4 h-4 text-primary" />
          <span className="text-sm font-medium text-foreground">Temporada {tournament.year} finalizada</span>
        </div>
      )}
      {/* Round navigation */}
      <div className="flex items-center justify-center gap-4">
        <Button variant="plain" size="plain"
          onClick={() => setCurrentRound((r) => Math.max(1, r - 1))}
          disabled={currentRound <= 1}
          className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>
        <span className="font-display font-bold text-foreground text-sm min-w-[100px] text-center">
          Rodada {currentRound} / {totalRounds}
        </span>
        <Button variant="plain" size="plain"
          onClick={() => setCurrentRound((r) => Math.min(totalRounds, r + 1))}
          disabled={currentRound >= totalRounds}
          className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </Button>
        {unplayedInRound.length > 0 && (
          <Button variant="plain" size="plain"
            onClick={handleSimulateRound}
            title={`Simular ${unplayedInRound.length} ${unplayedInRound.length === 1 ? "jogo" : "jogos"}`}
            className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
          >
            <Play className="w-4 h-4" />
          </Button>
        )}
        {onResetDraw && !tournament.finalized && noneEverPlayed && (
          <Button variant="plain" size="plain"
            onClick={() => {
              if (confirm("Refazer os confrontos? Os jogos atuais serão substituídos.")) onResetDraw();
            }}
            title="Refazer confrontos"
            className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          >
            <Shuffle className="w-4 h-4" />
          </Button>
        )}
        <ScreenshotButton targetRef={roundsRef as any} filename={`rodada-${currentRound}.png`} mode="rounds" />
      </div>

      {/* Simulate round button */}
      {/* Simulate round icon in header area */}

      {/* Matches */}
      {(() => {
        const isGroupFormat = tournament.format === "grupos";
        const hasGroups = isGroupFormat && roundMatches.some((m) => m.group != null);

        const renderMatch = (match: Match) => {
          const home = getTeam(match.homeTeamId);
          const away = getTeam(match.awayTeamId);
          const rivalryLevel = getLevel(match.homeTeamId, match.awayTeamId);
          return (
            <Button variant="plain" size="plain"
              key={match.id}
              onClick={() => setSelectedMatch(match)}
              data-photo-match="true"
              data-photo-rivalry={rivalryLevel || undefined}
              className="relative w-full p-3 rounded-xl surface-card border border-border hover:border-primary/40 transition-all text-left"
            >
              {rivalryLevel > 0 && <span className="absolute right-1.5 top-1 text-xs" title={`Clássico nível ${rivalryLevel}/5`}>🔥</span>}
              <div className="flex items-center gap-3" data-photo-row="true">
                <div className="flex-1 flex items-center gap-2 justify-end" data-photo-side="home">
                  <span className="text-xs font-medium text-foreground truncate">
                    {home?.shortName || home?.abbreviation || "Time Excluído"}
                  </span>
                  <div className="w-6 h-6 flex items-center justify-center shrink-0">
                    {home?.logo ? (
                      <img src={home.logo} alt="" className="w-6 h-6 object-contain" />
                    ) : (
                      <Shield className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 min-w-[60px] justify-center">
                  {match.played ? (
                    <>
                      <span className="text-sm font-bold text-foreground w-5 text-center">{match.homeScore}</span>
                      <span className="text-xs text-muted-foreground">×</span>
                      <span className="text-sm font-bold text-foreground w-5 text-center">{match.awayScore}</span>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">vs</span>
                  )}
                </div>
                <div className="flex-1 flex items-center gap-2" data-photo-side="away">

                  <div className="w-6 h-6 flex items-center justify-center shrink-0">
                    {away?.logo ? (
                      <img src={away.logo} alt="" className="w-6 h-6 object-contain" />
                    ) : (
                      <Shield className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>
                  <span className="text-xs font-medium text-foreground truncate">
                    {away?.shortName || away?.abbreviation || "Time Excluído"}
                  </span>
                </div>
              </div>
            </Button>
          );
        };

        if (hasGroups) {
          const groups = [...new Set(roundMatches.map((m) => m.group!))].sort((a, b) => a - b);
          return (
            <div className="space-y-4">
              {groups.map((group) => (
                <div key={group} className="space-y-2">
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                      Grupo {String.fromCharCode(64 + group)}
                    </span>
                    <div className="flex-1 h-px bg-border" />
                  </div>
                  {roundMatches.filter((m) => m.group === group).map(renderMatch)}
                </div>
              ))}
            </div>
          );
        }

        return <div className="space-y-2">{roundMatches.map(renderMatch)}</div>;
      })()}

      {/* Match Popup */}
      {selectedMatch && (
        <MatchPopup
          match={selectedMatch}
          homeTeam={getTeam(selectedMatch.homeTeamId)}
          awayTeam={getTeam(selectedMatch.awayTeamId)}
          rateInfluence={tournament.settings.rateInfluence}
          tournament={tournament}
          allTeams={teams}
          allPlayers={players}
          onPersist={onUpdateMatch}
          onSave={(updated) => {
            onUpdateMatch(updated);
            setSelectedMatch(null);
          }}
          onCancel={() => setSelectedMatch(null)}
        />
      )}
    </div>
  );
}
