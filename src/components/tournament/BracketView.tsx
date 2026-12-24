import { useState, useRef } from "react";
import { Match, Team, Tournament, KnockoutStage, STAGE_TEAM_COUNTS, Player } from "@/types/tournament";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { championBoxStyle } from "@/lib/teamColors";
import { Shield, Play, Trophy, Medal, UserPlus, Shuffle, Plus, Trash2, RotateCcw, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  simulateFullMatch,
  simulateHalf,
  generateMatchStats,
  generateMinuteByMinuteEvents,
  getSuspendedPlayerIds,
} from "@/lib/simulation";
import { effectiveMatchRate } from "@/lib/playerSkill";
import { fetchTeamLineups, pickStartingXIWithSubs, type SolaraLineup } from "@/lib/solaraLineups";
import MatchPopup from "./MatchPopup";
import BracketTeamEditor from "./BracketTeamEditor";
import ScreenshotButton from "@/components/ScreenshotButton";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import { useSkin } from "@/hooks/useSkin";
import { loadImage } from "@/hooks/useSkinImageStore";
import { useEffect } from "react";
import {
  resolveTie,
  pairAggregate,
  coinTossWinner,
  maxReplaysOf,
  tiebreakMode,
  autoResolveTie,
  isAutoTiebreak,
  buildThirdPlacePair,
  type TiePair,
} from "@/lib/tieBreaker";
import { ChevronDown } from "lucide-react";
import { useRivalries } from "@/hooks/useRivalries";

interface BracketViewProps {
  tournament: Tournament;
  teams: Team[];
  players?: Player[];
  onUpdateMatch: (match: Match) => void;
  onBatchUpdateMatches?: (matches: Match[]) => void;
  onGenerateBracket: () => void;
  onFinalize?: () => void;
  onAddMatch?: (match: Match) => void;
  onRemoveMatch?: (matchId: string, pairId?: string) => void;
  onResetDraw?: () => void;
}

const STAGE_LABELS: Record<string, string> = {
  "1/64": "32-avos de Final",
  "1/32": "16-avos de Final",
  "1/16": "Oitavas de Final",
  "1/8": "Quartas de Final",
  "1/4": "Semifinal",
  "1/2": "Final",
};

function getStagesFromStart(start: string): string[] {
  const all = ["1/64", "1/32", "1/16", "1/8", "1/4", "1/2"];
  let idx = all.indexOf(start);

  // Se não achar a chave, tenta buscar pelo label (ex: "Oitavas de Final")
  if (idx === -1) {
    const foundKey = Object.keys(STAGE_LABELS).find((k) => STAGE_LABELS[k] === start);
    if (foundKey) idx = all.indexOf(foundKey);
  }

  // Fallback mais seguro: retorna a partir das oitavas em vez de colapsar tudo na final
  return idx >= 0 ? all.slice(idx) : ["1/8", "1/4", "1/2"];
}

function getAggregate(leg1: Match, leg2: Match): { home: number; away: number } {
  const home = (leg1.homeScore || 0) + (leg1.homeExtraTime || 0) + (leg2.awayScore || 0) + (leg2.awayExtraTime || 0);
  const away = (leg1.awayScore || 0) + (leg1.awayExtraTime || 0) + (leg2.homeScore || 0) + (leg2.homeExtraTime || 0);
  return { home, away };
}

export default function BracketView({
  tournament,
  teams,
  players,
  onUpdateMatch,
  onBatchUpdateMatches,
  onGenerateBracket,
  onFinalize,
  onAddMatch,
  onRemoveMatch,
  onResetDraw,
}: BracketViewProps) {
  const { getLevel } = useRivalries();
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [editingTeam, setEditingTeam] = useState<{ match: Match; side: "home" | "away" } | null>(null);
  const [openReplays, setOpenReplays] = useState<Record<string, boolean>>({});
  const bracketRef = useRef<HTMLDivElement>(null);
  const matches = tournament.matches || []; // Deixamos apenas uma declaração
  const { activeSkin } = useSkin();
  const [skinImage, setSkinImage] = useState<string | null>(null);

  useEffect(() => {
    const bg = activeSkin?.extras?.backgroundImage;
    if (bg?.startsWith("idb:")) {
      const [, skinId, key] = bg.split(":");
      loadImage(skinId, key).then((url) => setSkinImage(url));
    } else {
      setSkinImage(bg || null);
    }
  }, [activeSkin]);

  const getTeam = (id: string) => teams.find((t) => t.id === id);

  const legMode = tournament.settings.knockoutLegMode || "single";
  const finalSingleLeg = tournament.settings.finalSingleLeg ?? false;
  const thirdPlaceMatch = tournament.settings.thirdPlaceMatch ?? false;
  const awayGoalsRule = tournament.settings.awayGoalsRule ?? false;

  if (matches.length === 0) {
    const hasEnoughTeams = tournament.teamIds.length >= 2;
    return (
      <div className="text-center py-12 space-y-4">
        <p className="text-sm text-muted-foreground">
          {hasEnoughTeams
            ? 'Use o botão "Sortear Times" para gerar o chaveamento'
            : `Adicione pelo menos 2 times (${tournament.teamIds.length} adicionados)`}
        </p>
        {hasEnoughTeams && (
          <Button onClick={onGenerateBracket} className="gap-2 skin-action surface-primary text-primary-foreground">
            <Shuffle className="w-4 h-4" />
            Sortear Times
          </Button>
        )}
      </div>
    );
  }

  const startStage = tournament.mataMataInicio || "1/8";
  const stages = getStagesFromStart(startStage);

  const thirdPlacePair = buildThirdPlacePair(matches);
  const thirdPlaceMainMatches = thirdPlacePair ? [thirdPlacePair.leg1] : [];
  const isThirdPlaceReplay = (match: Match) => {
    if (!match.isReplay) return false;
    if (match.isThirdPlace) return true;
    return thirdPlaceMainMatches.some((third) => {
      if (match.pairId && third.pairId) return match.pairId === third.pairId;
      const sameTeams =
        (match.homeTeamId === third.homeTeamId && match.awayTeamId === third.awayTeamId) ||
        (match.homeTeamId === third.awayTeamId && match.awayTeamId === third.homeTeamId);
      return sameTeams && match.round === third.round;
    });
  };
  const thirdPlaceMatches = matches.filter((m) => m.isThirdPlace || isThirdPlaceReplay(m));
  const regularMatches = matches.filter((m) => !m.isThirdPlace && !isThirdPlaceReplay(m));

  const matchesByStage: Record<string, Match[]> = {};
  stages.forEach((stage, i) => {
    matchesByStage[stage] = regularMatches.filter((m) => m.round === i + 1);
  });

function getPairs(stageMatches: Match[]): TiePair[] {
    const pairMap = new Map<string, { leg1?: Match; leg2?: Match; replays: Match[] }>();
    const singles: TiePair[] = [];
    const looseReplays: Match[] = [];
    for (const m of stageMatches) {
      if (m.pairId) {
        if (!pairMap.has(m.pairId)) pairMap.set(m.pairId, { replays: [] });
        const pair = pairMap.get(m.pairId)!;
        if (m.isReplay) pair.replays.push(m);
        else if (m.leg === 1 || m.leg === undefined) pair.leg1 = m;
        else pair.leg2 = m;
      } else if (m.isReplay) {
        looseReplays.push(m);
      } else {
        singles.push({ leg1: m, leg2: null, replays: [] });
      }
    }
    const result: TiePair[] = [];
    for (const pair of pairMap.values()) {
      if (pair.leg1)
        result.push({
          leg1: pair.leg1,
          leg2: pair.leg2 || null,
          replays: pair.replays.sort((a, b) => (a.replayIndex || 0) - (b.replayIndex || 0)),
        });
    }
    for (const s of singles) {
      s.replays = looseReplays.filter(
        (r) => r.homeTeamId === s.leg1.homeTeamId || r.homeTeamId === s.leg1.awayTeamId,
      );
      result.push(s);
    }
    return result;
  }

  const getTieResult = (pair: TiePair): string | null =>
    resolveTie(pair, tournament.settings).winnerId;

  const getSemiLoser = (pair: TiePair): string | null => {
    const winner = getTieResult(pair);
    if (!winner) return null;
    return winner === pair.leg1.homeTeamId ? pair.leg1.awayTeamId : pair.leg1.homeTeamId;
  };

  const finalStage = stages[stages.length - 1];
  const finalMatchesList = matchesByStage[finalStage] || [];
  const finalPairs = getPairs(finalMatchesList);
  const allFinalResolved = finalPairs.length > 0 && finalPairs.every((p) => getTieResult(p) !== null);

  const simulateMatch = (match: Match, isLeg1OfPair = false, lineupMap?: Map<string, SolaraLineup | null>): Match => {
    const home = getTeam(match.homeTeamId);
    const away = getTeam(match.awayTeamId);
    const allPlayersList = players || [];
    const homeSquad = allPlayersList.filter((p) => p.teamId === match.homeTeamId);
    const awaySquad = allPlayersList.filter((p) => p.teamId === match.awayTeamId);
    const homeBase = tournament.settings.rateInfluence ? (home?.rate ?? 5) : 5;
    const awayBase = tournament.settings.rateInfluence ? (away?.rate ?? 5) : 5;
    const homeRate = tournament.settings.rateInfluence ? effectiveMatchRate(homeBase, homeSquad) : homeBase;
    const awayRate = tournament.settings.rateInfluence ? effectiveMatchRate(awayBase, awaySquad) : awayBase;
    const result = simulateFullMatch(homeRate, awayRate);
    let homeScore = result.total[0];
    let awayScore = result.total[1];
    let homePenalties: number | undefined;
    let awayPenalties: number | undefined;
    if (
      homeScore === awayScore &&
      !isLeg1OfPair &&
      tiebreakMode(tournament.settings) !== "replay" &&
      isAutoTiebreak(tournament.settings)
    ) {
      homePenalties = Math.floor(Math.random() * 3) + 3;
      awayPenalties = homePenalties + (Math.random() > 0.5 ? 1 : -1);
      if (awayPenalties < 0) awayPenalties = homePenalties + 1;
    }
    const rivalryLevel = getLevel(match.homeTeamId, match.awayTeamId);
    const stats = generateMatchStats(homeRate, awayRate, homeScore, awayScore, {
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
        const availHome = pickStartingXIWithSubs(homePl, suspHome, lineupMap?.get(home.id) ?? null);
        const availAway = pickStartingXIWithSubs(awayPl, suspAway, lineupMap?.get(away.id) ?? null);
        events = generateMinuteByMinuteEvents(
          home,
          away,
          availHome,
          availAway,
          stats,
          homeScore,
          awayScore,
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
      homeScore,
      awayScore,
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
      ...(homePenalties !== undefined && { homePenalties, awayPenalties }),
    };
  };

  const simulateLeg2 = (leg2: Match, leg1: Match): Match => {
    const home = getTeam(leg2.homeTeamId);
    const away = getTeam(leg2.awayTeamId);
    const allPlayersList = players || [];
    const homeBase = tournament.settings.rateInfluence ? (home?.rate ?? 5) : 5;
    const awayBase = tournament.settings.rateInfluence ? (away?.rate ?? 5) : 5;
    const homeRate = tournament.settings.rateInfluence
      ? effectiveMatchRate(
          homeBase,
          allPlayersList.filter((p) => p.teamId === leg2.homeTeamId),
        )
      : homeBase;
    const awayRate = tournament.settings.rateInfluence
      ? effectiveMatchRate(
          awayBase,
          allPlayersList.filter((p) => p.teamId === leg2.awayTeamId),
        )
      : awayBase;
    const result = simulateFullMatch(homeRate, awayRate);
    let homeScore = result.total[0];
    let awayScore = result.total[1];
    let homeExtraTime: number | undefined;
    let awayExtraTime: number | undefined;
    let homeScoreET1: number | undefined;
    let awayScoreET1: number | undefined;
    let homeScoreET2: number | undefined;
    let awayScoreET2: number | undefined;
    let homePenalties: number | undefined;
    let awayPenalties: number | undefined;
    const rivalryLevel = getLevel(leg2.homeTeamId, leg2.awayTeamId);

    const generatePenalties = () => {
      if (tiebreakMode(tournament.settings) === "replay" || !isAutoTiebreak(tournament.settings))
        return { homePenalties: undefined, awayPenalties: undefined };
      const homePens = Math.floor(Math.random() * 3) + 3;
      let awayPens = homePens + (Math.random() > 0.5 ? 1 : -1);
      if (awayPens < 0) awayPens = homePens + 1;
      return { homePenalties: homePens, awayPenalties: awayPens };
    };

    const regularAggregate = getAggregate(leg1, { ...leg2, homeScore, awayScore });
    const regularTied = regularAggregate.home === regularAggregate.away;

    if (regularTied) {
      const homeTeamAwayGoalsRegular = awayScore;
      const awayTeamAwayGoals = (leg1.awayScore || 0) + (leg1.awayExtraTime || 0);
      const awayGoalsDecidesRegular = awayGoalsRule && homeTeamAwayGoalsRegular !== awayTeamAwayGoals;

      if (!awayGoalsDecidesRegular) {
        if (tournament.settings.extraTime) {
          const et1 = simulateHalf(homeRate, awayRate, true);
          const et2 = simulateHalf(homeRate, awayRate, true);
          homeExtraTime = et1[0] + et2[0];
          awayExtraTime = et1[1] + et2[1];
          homeScoreET1 = et1[0];
          awayScoreET1 = et1[1];
          homeScoreET2 = et2[0];
          awayScoreET2 = et2[1];

          const extraAggregate = getAggregate(leg1, {
            ...leg2,
            homeScore,
            awayScore,
            homeExtraTime,
            awayExtraTime,
          });

          const extraTied = extraAggregate.home === extraAggregate.away;
          const homeTeamAwayGoalsAfterExtra = awayScore + (awayExtraTime || 0);
          const awayGoalsDecidesAfterExtra = awayGoalsRule && homeTeamAwayGoalsAfterExtra !== awayTeamAwayGoals;

          if (extraTied && !awayGoalsDecidesAfterExtra) {
            const pens = generatePenalties();
            homePenalties = pens.homePenalties;
            awayPenalties = pens.awayPenalties;
          }
        } else {
          const pens = generatePenalties();
          homePenalties = pens.homePenalties;
          awayPenalties = pens.awayPenalties;
        }
      }
    }

    const stats = generateMatchStats(homeRate, awayRate, homeScore, awayScore, {
      home: result.xg[0],
      away: result.xg[1],
    }, rivalryLevel);

    return {
      ...leg2,
      homeScore,
      awayScore,
      homeScoreH1: result.h1[0],
      awayScoreH1: result.h1[1],
      homeScoreH2: result.h2[0],
      awayScoreH2: result.h2[1],
      homeStats: stats.homeStats,
      awayStats: stats.awayStats,
      played: true,
      ...(homeExtraTime !== undefined && {
        homeExtraTime,
        awayExtraTime,
        homeScoreET1,
        awayScoreET1,
        homeScoreET2,
        awayScoreET2,
      }),
      ...(homePenalties !== undefined && { homePenalties, awayPenalties }),
    };
  };

  const handleResetMatchResult = (match: Match) => {
    onUpdateMatch({
      ...match,
      homeScore: undefined,
      awayScore: undefined,
      homeExtraTime: undefined,
      awayExtraTime: undefined,
      homePenalties: undefined,
      awayPenalties: undefined,
      played: false,
    });
    toast.success("Resultado reiniciado");
  };

  const handleResetMatchTeams = (match: Match) => {
    onUpdateMatch({
      ...match,
      homeTeamId: "",
      awayTeamId: "",
      homeScore: undefined,
      awayScore: undefined,
      homeExtraTime: undefined,
      awayExtraTime: undefined,
      homePenalties: undefined,
      awayPenalties: undefined,
      played: false,
    });
    toast.success("Times e resultado reiniciados");
  };

  /**
   * Aplica os desempates automáticos (jogos extras + sorteio) sobre as partidas
   * recém simuladas, quando o modo automático está ativo.
   */
  const withAutoTiebreaks = (
    updated: Match[],
    scope: Match[],
    lineupMap?: Map<string, SolaraLineup | null>,
  ): Match[] => {
    if (!isAutoTiebreak(tournament.settings)) return updated;
    const byId = new Map(updated.map((m) => [m.id, m]));
    const merged = scope.map((m) => byId.get(m.id) || m);
    updated.forEach((m) => {
      if (!merged.some((x) => x.id === m.id)) merged.push(m);
    });
    const extra: Match[] = [];
    getPairs(merged).forEach((pair) => {
      // Disputa de 3º lugar nunca é decidida automaticamente: empate abre a
      // gaveta de desempate para o usuário escolher (jogo extra ou sorteio).
      if (pair.leg1.isThirdPlace) return;
      const produced = autoResolveTie(pair, tournament.settings, (m) =>
        simulateMatch(m, false, lineupMap),
      );
      extra.push(...produced);
    });
    if (extra.length === 0) return updated;
    const out = updated.filter((m) => !extra.some((e) => e.id === m.id));
    return [...out, ...extra];
  };

  const handleSimulateStage = async (stage: string) => {
    const stageMatches = matchesByStage[stage]?.filter((m) => !m.played && m.homeTeamId && m.awayTeamId) || [];
    if (stageMatches.length === 0) return;
    const teamIdsInStage = Array.from(
      new Set(stageMatches.flatMap((m) => [m.homeTeamId, m.awayTeamId]).filter(Boolean) as string[]),
    );
    const lineupMap = await fetchTeamLineups(teamIdsInStage);
    const firstPass = stageMatches.map((match) => {
      if (match.pairId && match.leg === 2) return match;
      return simulateMatch(match, !!(match.pairId && match.leg === 1), lineupMap);
    });
    const updated = firstPass.map((match) => {
      if (match.pairId && match.leg === 2 && !match.played) {
        const leg1 =
          firstPass.find((m) => m.pairId === match.pairId && m.leg === 1 && m.played) ||
          matchesByStage[stage].find((m) => m.pairId === match.pairId && m.leg === 1 && m.played);
        if (leg1) return simulateLeg2(match, leg1);
        return simulateMatch(match, false, lineupMap);
      }
      return match;
    });
    if (onBatchUpdateMatches) {
      onBatchUpdateMatches(withAutoTiebreaks(updated, matchesByStage[stage] || [], lineupMap));
    } else {
      withAutoTiebreaks(updated, matchesByStage[stage] || [], lineupMap).forEach((m) => onUpdateMatch(m));
    }
  };

  const handleSimulateThirdPlace = async () => {
    const unplayed = thirdPlaceMainMatches.filter((m) => !m.played && m.homeTeamId && m.awayTeamId);
    if (unplayed.length === 0) return;
    const teamIds = Array.from(
      new Set(unplayed.flatMap((m) => [m.homeTeamId, m.awayTeamId]).filter(Boolean) as string[]),
    );
    const lineupMap = await fetchTeamLineups(teamIds);
    const updated = unplayed.map((m) => simulateMatch(m, false, lineupMap));
    const final = withAutoTiebreaks(updated, thirdPlaceMatches, lineupMap);
    if (onBatchUpdateMatches) onBatchUpdateMatches(final);
    else final.forEach((m) => onUpdateMatch(m));

    // Empate no 3º lugar: abre a gaveta de desempate em vez de criar jogos
    // extras automaticamente.
    const thirdPair: TiePair = {
      leg1: final.find((m) => m.isThirdPlace && !m.isReplay) || thirdPlaceMatches.find((m) => !m.isReplay)!,
      leg2: null,
      replays: final
        .filter((m) => m.isReplay && isThirdPlaceReplay(m))
        .sort((a, b) => (a.replayIndex || 0) - (b.replayIndex || 0)),
    };
    if (thirdPair.leg1 && resolveTie(thirdPair, tournament.settings).needsTiebreak) {
      setOpenReplays((prev) => ({ ...prev, [thirdPair.leg1.id]: true }));
      toast.info("Disputa de 3º lugar empatada — decida na gaveta do jogo (jogo extra ou sorteio).");
    }
  };

  const handleAddMatch = (stageIdx: number) => {
    if (!onAddMatch) return;
    const stageType = tournament.format === "grupos" ? "knockout" : undefined;
    if (legMode === "home-away") {
      const pairId = crypto.randomUUID();
      const leg1: Match = {
        id: crypto.randomUUID(),
        tournamentId: tournament.id,
        round: stageIdx + 1,
        homeTeamId: "",
        awayTeamId: "",
        homeScore: 0,
        awayScore: 0,
        played: false,
        leg: 1,
        pairId,
        stage: stageType as any,
      };
      const leg2: Match = {
        id: crypto.randomUUID(),
        tournamentId: tournament.id,
        round: stageIdx + 1,
        homeTeamId: "",
        awayTeamId: "",
        homeScore: 0,
        awayScore: 0,
        played: false,
        leg: 2,
        pairId,
        stage: stageType as any,
      };
      if (onBatchUpdateMatches) {
        onBatchUpdateMatches([...matches, leg1, leg2]);
      } else {
        onAddMatch(leg1);
        onAddMatch(leg2);
      }
    } else {
      onAddMatch({
        id: crypto.randomUUID(),
        tournamentId: tournament.id,
        round: stageIdx + 1,
        homeTeamId: "",
        awayTeamId: "",
        homeScore: 0,
        awayScore: 0,
        played: false,
        stage: stageType as any,
      });
    }
    toast.success("Confronto adicionado!");
  };

  const handleRemoveMatch = (match: Match) => {
    if (!onRemoveMatch) return;
    onRemoveMatch(match.id, match.pairId);
    toast.success("Confronto removido!");
  };

  // ─── Jogos extras (replays) e sorteio ───

  const handleAddReplay = (pair: TiePair) => {
    const played = (pair.replays || []).length;
    const limit = maxReplaysOf(tournament.settings);
    if ((pair.replays || []).some((replay) => !replay.played)) {
      toast.error("Simule o jogo extra pendente antes de criar outro.");
      return;
    }
    if (limit > 0 && played >= limit) {
      toast.error(`Limite de ${limit} jogo(s) extra(s) atingido — decida no sorteio.`);
      return;
    }
    const pairId = pair.leg1.pairId || crypto.randomUUID();
    const linkedLeg1 = pair.leg1.pairId ? pair.leg1 : { ...pair.leg1, pairId };
    const replay: Match = {
      id: crypto.randomUUID(),
      tournamentId: tournament.id,
      round: pair.leg1.round,
      homeTeamId: pair.leg1.homeTeamId,
      awayTeamId: pair.leg1.awayTeamId,
      homeScore: 0,
      awayScore: 0,
      played: false,
      isReplay: true,
      isThirdPlace: pair.leg1.isThirdPlace,
      replayIndex: played + 1,
      pairId,
      stage: pair.leg1.stage,
    };
    if (onBatchUpdateMatches) {
      onBatchUpdateMatches([
        ...matches.map((match) => (match.id === linkedLeg1.id ? linkedLeg1 : match)),
        replay,
      ]);
    } else {
      if (!pair.leg1.pairId) onUpdateMatch(linkedLeg1);
      onAddMatch?.(replay);
    }
    setOpenReplays((prev) => ({ ...prev, [pair.leg1.id]: true }));
    toast.success(`Jogo extra ${replay.replayIndex} criado`);
  };

  const handleSimulateReplay = async (pair: TiePair, replay: Match) => {
    const lineupMap = await fetchTeamLineups([replay.homeTeamId, replay.awayTeamId].filter(Boolean));
    // Jogo extra é uma decisão isolada: pode terminar em pênaltis se ainda houver
    // tentativas esgotadas, caso contrário fica empatado e abre nova rodada/sorteio.
    const simulated = simulateMatch(replay, false, lineupMap);
    onUpdateMatch(simulated);
  };

  const handleCoinToss = (pair: TiePair) => {
    const winnerId = coinTossWinner(pair.leg1);
    onUpdateMatch({ ...pair.leg1, coinTossWinnerId: winnerId });
    toast.success(`Sorteio: ${getTeam(winnerId)?.name || "time"} avança`);
  };

  const handleAdvanceStage = (stageIndex: number) => {
    const stage = stages[stageIndex];
    const nextStage = stages[stageIndex + 1];
    if (!nextStage) return;

    const stageMatchesList = matchesByStage[stage] || [];
    const nextStageMatches = matchesByStage[nextStage] || [];

    const pairs = getPairs(stageMatchesList);
    const allResolved = pairs.every((p) => getTieResult(p) !== null);
    if (!allResolved) return;

    if (nextStageMatches.length > 0) return;

    const winners = pairs.map(getTieResult).filter(Boolean) as string[];
    const isFinalStage = stageIndex + 1 === stages.length - 1;
    const useSingleLeg = legMode === "single" || (isFinalStage && finalSingleLeg);

    const newMatches: Match[] = [];
    const stageType = tournament.format === "grupos" ? "knockout" : undefined;

    if (useSingleLeg) {
      for (let i = 0; i < winners.length; i += 2) {
        if (i + 1 < winners.length) {
          newMatches.push({
            id: crypto.randomUUID(),
            tournamentId: tournament.id,
            round: stageIndex + 2,
            homeTeamId: winners[i],
            awayTeamId: winners[i + 1],
            homeScore: 0,
            awayScore: 0,
            played: false,
            stage: stageType as any,
          });
        }
      }
    } else {
      for (let i = 0; i < winners.length; i += 2) {
        if (i + 1 < winners.length) {
          const pairId = crypto.randomUUID();
          newMatches.push({
            id: crypto.randomUUID(),
            tournamentId: tournament.id,
            round: stageIndex + 2,
            homeTeamId: winners[i],
            awayTeamId: winners[i + 1],
            homeScore: 0,
            awayScore: 0,
            played: false,
            leg: 1,
            pairId,
            stage: stageType as any,
          });
          newMatches.push({
            id: crypto.randomUUID(),
            tournamentId: tournament.id,
            round: stageIndex + 2,
            homeTeamId: winners[i + 1],
            awayTeamId: winners[i],
            homeScore: 0,
            awayScore: 0,
            played: false,
            leg: 2,
            pairId,
            stage: stageType as any,
          });
        }
      }
    }

    const semiStageIdx = stages.length - 2;
    if (thirdPlaceMatch && stageIndex === semiStageIdx && !matches.some((m) => m.isThirdPlace)) {
      const losers = pairs.map(getSemiLoser).filter(Boolean) as string[];
      if (losers.length === 2) {
        newMatches.push({
          id: crypto.randomUUID(),
          tournamentId: tournament.id,
          round: stageIndex + 2,
          homeTeamId: losers[0],
          awayTeamId: losers[1],
          homeScore: 0,
          awayScore: 0,
          played: false,
          isThirdPlace: true,
          stage: stageType as any,
        });
      }
    }

    if (newMatches.length > 0 && onBatchUpdateMatches) {
      onBatchUpdateMatches([...matches, ...newMatches]);
    }
  };

  // ─── Render helpers ───

  /** Placar agregado + gaveta de jogos extras / sorteio abaixo do card. */
  const renderTieDrawer = (pair: TiePair) => {
    const res = resolveTie(pair, tournament.settings);
    const replays = pair.replays || [];
    const hasAggregate = !!pair.leg2 && !!res.aggregate;
    const limit = maxReplaysOf(tournament.settings);
    const canReplay =
      res.needsTiebreak &&
      !replays.some((replay) => !replay.played) &&
      !tournament.finalized &&
      (limit === 0 || replays.length < limit);
    const canCoinToss =
      res.needsTiebreak && !tournament.finalized && (tournament.settings.allowCoinToss ?? true);
    if (!hasAggregate && replays.length === 0 && !res.needsTiebreak && res.reason !== "coin-toss")
      return null;

    const open = openReplays[pair.leg1.id] ?? false;
    const decider = replays.filter((r) => r.played).slice(-1)[0];
    const scoreOf = (m: Match) =>
      `${(m.homeScore || 0) + (m.homeExtraTime || 0)} x ${(m.awayScore || 0) + (m.awayExtraTime || 0)}` +
      (m.homePenalties !== undefined ? ` (${m.homePenalties}-${m.awayPenalties} pên.)` : "");

    return (
      <div className="border-t border-border/30 surface-item">
        {hasAggregate && (
          <div className="px-2 py-1 flex items-center justify-between gap-1">
            <span className="text-[9px] font-bold text-foreground">
              Agregado {res.aggregate!.home} x {res.aggregate!.away}
            </span>
            {res.reason && res.reason !== "aggregate" && res.reason !== "single" && (
              <span className="text-[8px] text-muted-foreground truncate">
                {res.label?.split("—").slice(1).join("—").trim()}
              </span>
            )}
          </div>
        )}

        {(replays.length > 0 || res.reason === "coin-toss") && (
          <>
            <Button variant="plain" size="plain"
              onClick={() => setOpenReplays((p) => ({ ...p, [pair.leg1.id]: !open }))}
              className="w-full px-2 py-1 flex items-center justify-between gap-1 hover:bg-secondary/60 transition-colors"
            >
              <span className="text-[9px] font-semibold text-primary">
                {res.reason === "coin-toss" && !decider
                  ? "* decidido no sorteio"
                  : decider
                    ? `* jogo extra ${decider.replayIndex}: ${scoreOf(decider)}`
                    : `* ${replays.length} jogo(s) extra(s)`}
              </span>
              <ChevronDown
                data-photo-control="true"
                className={cn("w-3 h-3 text-muted-foreground transition-transform", open && "rotate-180")}
              />
            </Button>
            <div
              data-photo-expand="true"
              className={cn("px-2 pb-1 space-y-1", !open && "hidden")}
            >
              {replays.map((r) => (
                <Button variant="plain" size="plain"
                  key={r.id}
                  onClick={() => setSelectedMatch(r)}
                  className="w-full flex items-center justify-between gap-2 rounded surface-card px-1.5 py-1 text-left hover:bg-secondary/50"
                >
                  <span className="text-[8px] text-muted-foreground">Jogo extra {r.replayIndex}</span>
                  <span className="text-[9px] font-bold text-foreground">
                    {r.played ? scoreOf(r) : "—"}
                  </span>
                </Button>
              ))}
              {res.reason === "coin-toss" && (
                <div className="text-[8px] text-muted-foreground px-1">
                  Sorteio: {getTeam(res.winnerId!)?.shortName || getTeam(res.winnerId!)?.name}
                </div>
              )}
            </div>
          </>
        )}

        {res.needsTiebreak && (
          <div data-photo-control="true" className="px-2 py-1 flex flex-wrap items-center gap-1">
            {canReplay && (
              <Button variant="plain" size="plain"
                onClick={() => handleAddReplay(pair)}
                className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-bold hover:bg-primary/20"
              >
                + Jogo extra
              </Button>
            )}
            {replays.some((r) => !r.played) && (
              <Button variant="plain" size="plain"
                onClick={() => handleSimulateReplay(pair, replays.find((r) => !r.played)!)}
                className="px-1.5 py-0.5 rounded surface-item text-foreground text-[9px] hover:bg-secondary/70 border border-border"
              >
                Simular extra
              </Button>
            )}
            {canCoinToss && (
              <Button variant="plain" size="plain"
                onClick={() => handleCoinToss(pair)}
                className="px-1.5 py-0.5 rounded bg-warning/15 text-warning text-[9px] font-bold hover:bg-warning/25"
              >
                Sorteio
              </Button>
            )}
            {!canReplay && (
              <span className="text-[8px] text-muted-foreground">Limite de jogos extras atingido</span>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderPair = (pair: TiePair, pairIdx: number) => {
    const homeTeam = getTeam(pair.leg1.homeTeamId);
    const awayTeam = getTeam(pair.leg1.awayTeamId);
    const winner = getTieResult(pair);
    const rivalryLevel = getLevel(pair.leg1.homeTeamId, pair.leg1.awayTeamId);

    const getMatchTotalScore = (match: Match, side: "home" | "away") => {
      const base = side === "home" ? match.homeScore || 0 : match.awayScore || 0;
      const et = side === "home" ? match.homeExtraTime || 0 : match.awayExtraTime || 0;
      return base + et;
    };

    const hasExtraTime = (match: Match) =>
      match.played && ((match.homeExtraTime || 0) > 0 || (match.awayExtraTime || 0) > 0);
    const hasPenalties = (match: Match) => match.played && match.homePenalties !== undefined;

    const renderMatchFooter = (match: Match) => {
      const parts: string[] = [];
      if (hasExtraTime(match)) parts.push("AET");
      if (hasPenalties(match)) parts.push(`Pên: ${match.homePenalties}×${match.awayPenalties}`);
      if (parts.length === 0) return null;
      return (
        <div className="text-center py-0.5 surface-item border-t border-border/10">
          <span className="text-[9px] text-muted-foreground">{parts.join(" • ")}</span>
        </div>
      );
    };

    return (
      <div
        key={pair.leg1.id}
        data-photo-match="true"
        data-photo-rivalry={rivalryLevel || undefined}
        className="relative group/pair w-[220px] rounded-lg surface-card  border border-border overflow-visible"
      >
        {rivalryLevel > 0 && <span className="absolute right-1 top-1 z-10 text-xs" title={`Clássico nível ${rivalryLevel}/5`}>🔥</span>}
        {onRemoveMatch && !tournament.finalized && (
          <Button variant="plain" size="plain"
            data-photo-control="true"
            onClick={(e) => {
              e.stopPropagation();
              handleRemoveMatch(pair.leg1);
            }}
            className="absolute -top-2 -right-2 z-10 p-1 rounded-full bg-destructive text-destructive-foreground opacity-0 group-hover/pair:opacity-100 transition-opacity shadow-md"
            title="Remover confronto"
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        )}
        <ContextMenu>
          <ContextMenuTrigger>
            <Button variant="plain" size="plain"
              className="w-full text-left hover:bg-secondary/30 transition-all duration-150"
              onClick={() => setSelectedMatch(pair.leg1)}
            >
              {pair.leg2 && (
                <div className="flex items-center gap-1 px-2 py-1 border-b border-border/20">
                  <span className="text-[8px] text-muted-foreground">Ida</span>
                </div>
              )}
              <TeamRow
                team={homeTeam}
                score={pair.leg1.played ? getMatchTotalScore(pair.leg1, "home") : undefined}
                isWinner={winner === pair.leg1.homeTeamId}
                borderBottom
                hideEdit={!!tournament.finalized}
                onEditTeam={() => setEditingTeam({ match: pair.leg1, side: "home" })}
              />
              <TeamRow
                team={awayTeam}
                score={pair.leg1.played ? getMatchTotalScore(pair.leg1, "away") : undefined}
                isWinner={winner === pair.leg1.awayTeamId}
                hideEdit={!!tournament.finalized}
                onEditTeam={() => setEditingTeam({ match: pair.leg1, side: "away" })}
              />
              {!pair.leg2 && renderMatchFooter(pair.leg1)}
            </Button>
          </ContextMenuTrigger>
          <ContextMenuContent className="w-48">
            <ContextMenuItem onClick={() => setSelectedMatch(pair.leg1)} className="gap-2">
              <Play className="w-3.5 h-3.5" />
              Editar Resultado
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              onClick={() => handleResetMatchResult(pair.leg1)}
              className="gap-2 text-warning focus:text-warning"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reiniciar Resultado
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => handleResetMatchTeams(pair.leg1)}
              className="gap-2 text-destructive focus:text-destructive"
            >
              <UserMinus className="w-3.5 h-3.5" />
              Reiniciar Times
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>

        {pair.leg2 && (
          <ContextMenu>
            <ContextMenuTrigger>
              <Button variant="plain" size="plain"
                className="w-full text-left hover:bg-secondary/30 transition-all duration-150 border-t border-border/20"
                onClick={() => setSelectedMatch(pair.leg2!)}
              >
                <div className="flex items-center gap-1 px-2 py-1 border-b border-border/20">
                  <span className="text-[8px] text-muted-foreground">Volta</span>
                </div>
                <TeamRow
                  team={awayTeam}
                  score={pair.leg2!.played ? getMatchTotalScore(pair.leg2!, "home") : undefined}
                  isWinner={winner === pair.leg1.awayTeamId}
                  borderBottom
                  hideEdit={!!tournament.finalized}
                  onEditTeam={() => setEditingTeam({ match: pair.leg2!, side: "home" })}
                />
                <TeamRow
                  team={homeTeam}
                  score={pair.leg2!.played ? getMatchTotalScore(pair.leg2!, "away") : undefined}
                  isWinner={winner === pair.leg1.homeTeamId}
                  hideEdit={!!tournament.finalized}
                  onEditTeam={() => setEditingTeam({ match: pair.leg2!, side: "away" })}
                />
                {renderMatchFooter(pair.leg2!)}
              </Button>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-48">
              <ContextMenuItem onClick={() => setSelectedMatch(pair.leg2!)} className="gap-2">
                <Play className="w-3.5 h-3.5" />
                Editar Resultado
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem
                onClick={() => handleResetMatchResult(pair.leg2!)}
                className="gap-2 text-warning focus:text-warning"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reiniciar Resultado
              </ContextMenuItem>
              <ContextMenuItem
                onClick={() => handleResetMatchTeams(pair.leg2!)}
                className="gap-2 text-destructive focus:text-destructive"
              >
                <UserMinus className="w-3.5 h-3.5" />
                Reiniciar Times
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        )}

        {renderTieDrawer(pair)}
      </div>
    );
  };

  const renderThirdPlaceMatch = (match: Match) => {
    const home = getTeam(match.homeTeamId);
    const away = getTeam(match.awayTeamId);
    const rivalryLevel = getLevel(match.homeTeamId, match.awayTeamId);
    const homeTotal = match.played ? (match.homeScore || 0) + (match.homeExtraTime || 0) : undefined;
    const awayTotal = match.played ? (match.awayScore || 0) + (match.awayExtraTime || 0) : undefined;

    const hasET = match.played && ((match.homeExtraTime || 0) > 0 || (match.awayExtraTime || 0) > 0);
    const hasPens = match.played && match.homePenalties !== undefined;

    const thirdPair: TiePair = buildThirdPlacePair(thirdPlaceMatches) || { leg1: match, leg2: null, replays: [] };
    const winner = getTieResult(thirdPair);

    return (
      <div key={match.id} data-photo-match="true" data-photo-rivalry={rivalryLevel || undefined} className="relative w-[220px] rounded-lg overflow-hidden">
      {rivalryLevel > 0 && <span className="absolute right-1 top-1 z-10 text-xs" title={`Clássico nível ${rivalryLevel}/5`}>🔥</span>}
      <ContextMenu>
        <ContextMenuTrigger>
          <Button variant="plain" size="plain"
            onClick={() => setSelectedMatch(match)}
            className="w-[220px] rounded-lg surface-card  border border-warning/30 hover:border-warning/60 transition-all text-left overflow-hidden block"
          >
            <TeamRow
              team={home}
              score={homeTotal}
              isWinner={winner === match.homeTeamId}
              borderBottom
              hideEdit={!!tournament.finalized}
              onEditTeam={() => setEditingTeam({ match, side: "home" })}
            />
            <TeamRow
              team={away}
              score={awayTotal}
              isWinner={winner === match.awayTeamId}
              hideEdit={!!tournament.finalized}
              onEditTeam={() => setEditingTeam({ match, side: "away" })}
            />
            {(hasET || hasPens) && (
              <div className="text-center py-0.5 surface-item border-t border-border/10">
                <span className="text-[9px] text-muted-foreground">
                  {[hasET && "AET", hasPens && `Pên: ${match.homePenalties}×${match.awayPenalties}`]
                    .filter(Boolean)
                    .join(" • ")}
                </span>
              </div>
            )}
          </Button>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-48">
          <ContextMenuItem onClick={() => setSelectedMatch(match)} className="gap-2">
            <Play className="w-3.5 h-3.5" />
            Editar Resultado
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            onClick={() => handleResetMatchResult(match)}
            className="gap-2 text-warning focus:text-warning"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reiniciar Resultado
          </ContextMenuItem>
          <ContextMenuItem
            onClick={() => handleResetMatchTeams(match)}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <UserMinus className="w-3.5 h-3.5" />
            Reiniciar Times
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {renderTieDrawer(thirdPair)}
      </div>
    );
  };

  // ─── Componentes de ações por fase ───

  const StageActions = ({ stage, stageIdx }: { stage: string; stageIdx: number }) => {
    const stageMatches = matchesByStage[stage] || [];
    const unplayed = stageMatches.filter((m) => !m.played && m.homeTeamId && m.awayTeamId);
    const allPairs = getPairs(stageMatches);
    const allResolved = allPairs.length > 0 && allPairs.every((p) => getTieResult(p) !== null);
    const nextStage = stages[stageIdx + 1];
    const nextHasMatches = nextStage && (matchesByStage[nextStage]?.length || 0) > 0;

    return (
      <div data-photo-control="true" className="mb-2 flex flex-wrap items-center justify-center gap-2">
        {unplayed.length > 0 && (
          <Button variant="plain" size="plain"
            onClick={() => handleSimulateStage(stage)}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-primary/10 text-primary hover:bg-primary/20 text-[10px] font-bold transition-colors"
          >
            <Play className="w-3 h-3" />
            Simular ({unplayed.length})
          </Button>
        )}
        {allResolved && nextStage && !nextHasMatches && (
          <Button variant="plain" size="plain"
            onClick={() => handleAdvanceStage(stageIdx)}
            className="flex items-center gap-1 px-2 py-1 rounded-md surface-item text-foreground hover:bg-secondary/80 text-[10px] transition-colors border border-border"
          >
            Avançar →
          </Button>
        )}
        {onAddMatch && !tournament.finalized && (
          <Button variant="plain" size="plain"
            onClick={() => handleAddMatch(stageIdx)}
            className="flex items-center gap-1 px-2 py-1 rounded-md border border-dashed border-border/60 hover:border-primary/40 surface-item hover:bg-secondary/30 transition-colors text-[10px] text-muted-foreground"
          >
            <Plus className="w-3 h-3" />
            Adicionar
          </Button>
        )}
      </div>
    );
  };

  const renderChampionCard = () => {
    const champion = finalPairs.length > 0 ? getTieResult(finalPairs[0]) : null;
    const championTeam = champion ? getTeam(champion) : null;
    if (!championTeam) return null;

    const runnerUp = finalPairs[0]
      ? champion === finalPairs[0].leg1.homeTeamId
        ? finalPairs[0].leg1.awayTeamId
        : finalPairs[0].leg1.homeTeamId
      : null;
    const runnerUpTeam = runnerUp ? getTeam(runnerUp) : null;

    // Final score from the champion's perspective (aggregate over both legs + penalties)
    let finalScoreLabel: string | null = null;
    const finalPair = finalPairs[0];
    if (finalPair && finalPair.leg1.played && (!finalPair.leg2 || finalPair.leg2.played)) {
      const legs = [finalPair.leg1, ...(finalPair.leg2 ? [finalPair.leg2] : [])];
      let champGoals = 0;
      let otherGoals = 0;
      let pens: string | null = null;
      for (const leg of legs) {
        const champHome = leg.homeTeamId === champion;
        champGoals += champHome
          ? (leg.homeScore || 0) + (leg.homeExtraTime || 0)
          : (leg.awayScore || 0) + (leg.awayExtraTime || 0);
        otherGoals += champHome
          ? (leg.awayScore || 0) + (leg.awayExtraTime || 0)
          : (leg.homeScore || 0) + (leg.homeExtraTime || 0);
        if (leg.homePenalties != null && leg.awayPenalties != null) {
          pens = champHome
            ? `${leg.homePenalties}-${leg.awayPenalties} pên.`
            : `${leg.awayPenalties}-${leg.homePenalties} pên.`;
        }
      }
      finalScoreLabel = `${champGoals} x ${otherGoals}${pens ? ` (${pens})` : ""}`;
    }

    let thirdTeam: Team | undefined = undefined;
    const thirdWinnerId = thirdPlacePair ? getTieResult(thirdPlacePair) : null;
    if (thirdWinnerId) {
      thirdTeam = getTeam(thirdWinnerId);
    } else if (!thirdPlaceMatch) {
      const semiStageIdx = stages.length - 2;
      if (semiStageIdx >= 0) {
        const semiStage = stages[semiStageIdx];
        const semiPairs = getPairs(matchesByStage[semiStage] || []);
        const losers = semiPairs.map(getSemiLoser).filter(Boolean) as string[];
        if (losers.length === 2) {
          const allPlayedMatches = matches.filter((m) => m.played);
          const tiebreakers = tournament.settings.tiebreakers || [
            "Pontos",
            "Vitórias",
            "Saldo de Gols",
            "Gols Marcados",
          ];
          const ptsWin = tournament.settings.pointsWin ?? 3;
          const ptsDraw = tournament.settings.pointsDraw ?? 1;
          const ptsLoss = tournament.settings.pointsLoss ?? 0;

          const buildStats = (teamId: string) => {
            let wins = 0,
              draws = 0,
              losses = 0,
              gf = 0,
              ga = 0,
              points = 0;
            for (const m of allPlayedMatches) {
              const isHome = m.homeTeamId === teamId;
              const isAway = m.awayTeamId === teamId;
              if (!isHome && !isAway) continue;
              const tgf = isHome
                ? (m.homeScore || 0) + (m.homeExtraTime || 0)
                : (m.awayScore || 0) + (m.awayExtraTime || 0);
              const tga = isHome
                ? (m.awayScore || 0) + (m.awayExtraTime || 0)
                : (m.homeScore || 0) + (m.homeExtraTime || 0);
              gf += tgf;
              ga += tga;
              if (tgf > tga) {
                wins++;
                points += ptsWin;
              } else if (tgf < tga) {
                losses++;
                points += ptsLoss;
              } else {
                draws++;
                points += ptsDraw;
              }
            }
            return { points, wins, draws, losses, gf, ga, gd: gf - ga };
          };

          const statsA = buildStats(losers[0]);
          const statsB = buildStats(losers[1]);

          let bestLoser = losers[0];
          for (const tb of tiebreakers) {
            let diff = 0;
            switch (tb) {
              case "Pontos":
                diff = statsA.points - statsB.points;
                break;
              case "Vitórias":
                diff = statsA.wins - statsB.wins;
                break;
              case "Saldo de Gols":
                diff = statsA.gd - statsB.gd;
                break;
              case "Gols Marcados":
                diff = statsA.gf - statsB.gf;
                break;
              case "Empates":
                diff = statsA.draws - statsB.draws;
                break;
              case "Gols Sofridos":
                diff = statsB.ga - statsA.ga;
                break;
            }
            if (diff > 0) {
              bestLoser = losers[0];
              break;
            }
            if (diff < 0) {
              bestLoser = losers[1];
              break;
            }
          }
          thirdTeam = getTeam(bestLoser);
        }
      }
    }

    const champStyle = championBoxStyle(
      championTeam.colors,
      (tournament.settings as any)?.useTeamColors !== false
    );

    return (
      <div data-photo-champion="true" className="flex flex-col items-stretch justify-start w-[220px] flex-shrink-0">
        <div className="mb-3 text-center">
          <span className="text-xs font-bold text-primary tracking-tight">Campeão</span>
        </div>
        <div
          style={champStyle?.container}
          data-team-tint={champStyle ? "true" : undefined}
          className={cn(
            "rounded-xl border-2 overflow-hidden ",
            champStyle
              ? "surface-card shadow-black/25"
              : "border-primary/50 bg-gradient-to-b from-primary/15 via-primary/5 to-secondary/40 shadow-primary/20"
          )}
        >
          <div className={cn("flex items-center gap-3 px-4 py-3.5", !champStyle && "bg-gradient-to-r from-primary/10 to-transparent")}>
            <div
              style={champStyle?.accent}
              className={cn("w-8 h-8 rounded-full flex items-center justify-center shrink-0", !champStyle && "bg-primary/20")}
            >
              <Trophy className={cn("w-4.5 h-4.5", !champStyle && "text-primary")} style={champStyle?.text} />
            </div>
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
              {championTeam.logo ? (
                <img src={championTeam.logo} alt="" className="w-8 h-8 object-contain" />
              ) : (
                <Shield className="w-5 h-5 text-muted-foreground" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <span
                style={champStyle?.text}
                className={cn(
                  "text-sm font-bold block whitespace-normal [overflow-wrap:break-word] [word-break:normal]",
                  !champStyle && "text-foreground"
                )}
              >
                {championTeam.shortName || championTeam.name}
              </span>
              <span style={champStyle?.subtleText} className={cn("text-[10px] font-semibold", !champStyle && "text-primary")}>
                Campeão {tournament.year}
              </span>
            </div>
          </div>
          {finalScoreLabel && (
            <div
              style={champStyle?.divider}
              className={cn(
                "flex items-center justify-center gap-1.5 px-3 py-1.5 border-t",
                !champStyle && "border-border/30 surface-item"
              )}
            >
              <span
                style={champStyle?.subtleText}
                className={cn("text-[10px] font-bold uppercase tracking-wide", !champStyle && "text-muted-foreground")}
              >
                Final
              </span>
              <span
                style={champStyle?.text}
                className={cn("text-xs font-bold whitespace-nowrap", !champStyle && "text-foreground")}
              >
                {finalScoreLabel}
              </span>
            </div>
          )}
          {runnerUpTeam && (
            <div
              style={champStyle?.divider}
              className={cn("flex items-center gap-2.5 px-4 py-2.5 border-t", !champStyle && "border-border/30 surface-item")}
            >
              <span style={champStyle?.subtleText} className={cn("text-[10px] font-bold w-5 text-center", !champStyle && "text-muted-foreground")}>2º</span>
              <div className="w-5 h-5 flex items-center justify-center shrink-0">
                {runnerUpTeam.logo ? (
                  <img src={runnerUpTeam.logo} alt="" className="w-5 h-5 object-contain" />
                ) : (
                  <Shield className="w-3.5 h-3.5 text-muted-foreground/50" />
                )}
              </div>
              <span style={champStyle?.subtleText} className={cn("text-xs whitespace-normal [overflow-wrap:break-word] [word-break:normal]", !champStyle && "text-muted-foreground")}>
                {runnerUpTeam.shortName || runnerUpTeam.name}
              </span>
            </div>
          )}
          {thirdTeam && (
            <div
              style={champStyle?.divider}
              className={cn("flex items-center gap-2.5 px-4 py-2.5 border-t", !champStyle && "border-border/30 surface-item")}
            >
              <span style={champStyle?.subtleText} className={cn("text-[10px] font-bold w-5 text-center", !champStyle && "text-highlight")}>3º</span>
              <div className="w-5 h-5 flex items-center justify-center shrink-0">
                {thirdTeam.logo ? (
                  <img src={thirdTeam.logo} alt="" className="w-5 h-5 object-contain" />
                ) : (
                  <Shield className="w-3.5 h-3.5 text-muted-foreground/50" />
                )}
              </div>
              <span style={champStyle?.subtleText} className={cn("text-xs whitespace-normal [overflow-wrap:break-word] [word-break:normal]", !champStyle && "text-muted-foreground")}>
                {thirdTeam.shortName || thirdTeam.name}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Banner de finalização */}
      {(() => {
        const allMatchesPlayed = matches.length > 0 && regularMatches.every((m) => m.played);
        const thirdPlaceResolved = !thirdPlaceMatch || (!!thirdPlacePair && getTieResult(thirdPlacePair) !== null);
        const canFinalize = allFinalResolved && allMatchesPlayed && thirdPlaceResolved;
        if (!canFinalize || tournament.finalized || !onFinalize) return null;
        return (
          <div className="flex items-center justify-start gap-3 p-3 rounded-xl bg-primary/70 border border-primary/20">
            <Trophy className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium text-foreground">Chaveamento concluído!</span>
            <Button onClick={onFinalize} size="sm" className="gap-1.5 skin-action surface-primary text-primary-foreground">
              <Trophy className="w-3.5 h-3.5" />
              Finalizar
            </Button>
          </div>
        );
      })()}

      <div className="flex justify-end mb-1">
        {onResetDraw && !tournament.finalized && matches.every((m) => !m.played) && (
          <Button variant="plain" size="plain"
            onClick={() => {
              if (confirm("Refazer o sorteio? O chaveamento atual será substituído.")) onResetDraw();
            }}
            title="Refazer sorteio"
            className="p-1 mr-1 text-muted-foreground/40 hover:text-muted-foreground hover:bg-secondary/50 rounded-lg transition-colors"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </Button>
        )}
        <ScreenshotButton targetRef={bracketRef as any} filename="chaveamento.png" mode="bracket" discrete skinImage={skinImage} />
      </div>

      {/* Removemos a tag <img> daqui de dentro! */}
      <div
        data-photo-layout="bracket"
        className="overflow-x-auto overflow-y-hidden pb-2 will-change-transform min-h-[500px]"
        ref={bracketRef}
        style={{ transform: "translateZ(0)" }}
      >
        {(() => {
          const stagesBeforeFinal = stages.slice(0, -1);
          const finalStageKey = stages[stages.length - 1];
          const finalStagePairs = getPairs(matchesByStage[finalStageKey] || []);

          const getHalfPairs = (stage: string, half: "left" | "right") => {
            const pairs = getPairs(matchesByStage[stage] || []);
            const mid = Math.ceil(pairs.length / 2);
            return half === "left" ? pairs.slice(0, mid) : pairs.slice(mid);
          };

          const renderConnectorSvg = (pairsCount: number, mirrored = false) => {
            const groups = Math.floor(pairsCount / 2);
            if (groups === 0) return <div data-photo-connector="true" className="w-[24px] flex-shrink-0" />;
            return (
              <div data-photo-connector="true" className="relative w-[48px] flex-shrink-0" style={{ alignSelf: "stretch" }}>
                <svg
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: "100%",
                    overflow: "visible",
                  }}
                  preserveAspectRatio="none"
                >
                  {Array.from({ length: groups }).map((_, i) => {
                    const topCenter = ((i * 2 + 0.5) / pairsCount) * 100;
                    const botCenter = ((i * 2 + 1.5) / pairsCount) * 100;
                    const midY = (topCenter + botCenter) / 2;
                    const x0 = mirrored ? "100%" : "0%";
                    const x1 = "50%";
                    const x2 = mirrored ? "0%" : "100%";
                    return (
                      <g key={i}>
                        <line
                          x1={x0}
                          y1={`${topCenter}%`}
                          x2={x1}
                          y2={`${topCenter}%`}
                          stroke="hsl(var(--border))"
                          strokeWidth="1.5"
                        />
                        <line
                          x1={x0}
                          y1={`${botCenter}%`}
                          x2={x1}
                          y2={`${botCenter}%`}
                          stroke="hsl(var(--border))"
                          strokeWidth="1.5"
                        />
                        <line
                          x1={x1}
                          y1={`${topCenter}%`}
                          x2={x1}
                          y2={`${botCenter}%`}
                          stroke="hsl(var(--border))"
                          strokeWidth="1.5"
                        />
                        <line
                          x1={x1}
                          y1={`${midY}%`}
                          x2={x2}
                          y2={`${midY}%`}
                          stroke="hsl(var(--border))"
                          strokeWidth="1.5"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            );
          };

          const renderStageColumn = (
            stage: string,
            stageIdx: number,
            pairs: ReturnType<typeof getPairs>,
            showActions = true,
          ) => {
            // Verifica se a fase deve exibir "( Ida / Volta )"
            // Exibe se o modo geral for home-away E (não for a final OU a final NÃO for jogo único)
            const isTwoLeg = legMode === "home-away" && (stage !== finalStageKey || !finalSingleLeg);

            return (
              <div data-photo-stage="true" className="flex flex-col w-[240px]">
                <div className="flex flex-col items-center gap-1 pb-3 pt-1 flex-shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-primary tracking-tight">
                      {STAGE_LABELS[stage] || stage}
                    </span>
                    {/* Aplica a condição ajustada aqui */}
                    {isTwoLeg && <span className="text-[9px] text-muted-foreground">( Ida / Volta )</span>}
                  </div>
                  {showActions && <StageActions stage={stage} stageIdx={stageIdx} />}
                </div>
                <div className="flex flex-col flex-1 justify-around py-2 gap-2">
                  {pairs.map((pair, i) => (
                    <div key={pair.leg1.id} className="flex items-center justify-center">
                      {renderPair(pair, i)}
                    </div>
                  ))}
                </div>
              </div>
            );
          };

          // Only final — simple centered layout
          if (stagesBeforeFinal.length === 0) {
            return (
              <div className="flex flex-col items-center justify-center py-8 gap-6 mx-auto">
                {renderStageColumn(finalStageKey, stages.length - 1, finalStagePairs)}
                {thirdPlaceMainMatches.length > 0 && (
                  <div className="w-[220px]">
                    <div className="flex items-center justify-center gap-1.5 mb-1.5">
                      <Medal className="w-3.5 h-3.5 text-highlight" />
                      <span className="text-[10px] font-bold text-primary">3º Lugar</span>
                      {thirdPlaceMainMatches.some((m) => !m.played) && (
                        <Button variant="plain" size="plain"
                          data-photo-control="true"
                          onClick={handleSimulateThirdPlace}
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary hover:bg-primary/20 text-[9px] font-bold transition-colors"
                        >
                          <Play className="w-2 h-2" /> Simular
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-col gap-2">{thirdPlaceMainMatches.map(renderThirdPlaceMatch)}</div>
                  </div>
                )}
                {renderChampionCard()}
              </div>
            );
          }

          // Mirrored bracket layout
          return (
            <div className="inline-flex flex-col">
              <div className="flex flex-row items-stretch min-h-0">
                {/* ── LEFT BRACKET ── */}
                {stagesBeforeFinal.map((stage, stageIdx) => {
                  const leftPairs = getHalfPairs(stage, "left");
                  return (
                    <div key={`left-${stage}`} className="flex flex-row items-stretch">
                      {renderStageColumn(stage, stageIdx, leftPairs)}
                      {renderConnectorSvg(leftPairs.length)}
                    </div>
                  );
                })}

                {/* ── FINAL + 3º LUGAR + CAMPEÃO (center) ── */}
                <div className="flex flex-col items-center justify-center self-center">
                  {renderStageColumn(finalStageKey, stages.length - 1, finalStagePairs)}
                  {thirdPlaceMainMatches.length > 0 && (
                    <div className="w-[220px] mt-4">
                      <div className="flex items-center justify-center gap-1.5 mb-1.5">
                        <Medal className="w-3.5 h-3.5 text-highlight" />
                        <span className="text-[10px] font-bold text-primary">3º Lugar</span>
                        {thirdPlaceMainMatches.some((m) => !m.played) && (
                          <Button variant="plain" size="plain"
                          data-photo-control="true"
                            onClick={handleSimulateThirdPlace}
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary hover:bg-primary/20 text-[9px] font-bold transition-colors"
                          >
                            <Play className="w-2 h-2" /> Simular
                          </Button>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">{thirdPlaceMainMatches.map(renderThirdPlaceMatch)}</div>
                    </div>
                  )}
                  <div className="mt-4">{renderChampionCard()}</div>
                </div>

                {/* ── RIGHT BRACKET (reversed) ── */}
                {[...stagesBeforeFinal].reverse().map((stage) => {
                  const rightPairs = getHalfPairs(stage, "right");
                  const originalIdx = stagesBeforeFinal.indexOf(stage);
                  return (
                    <div key={`right-${stage}`} className="flex flex-row items-stretch">
                      {renderConnectorSvg(rightPairs.length, true)}
                      {renderStageColumn(stage, originalIdx, rightPairs, false)}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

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

      {editingTeam && (
        <BracketTeamEditor
          match={editingTeam.match}
          allTeams={teams.filter((t) => tournament.teamIds.includes(t.id))}
          side={editingTeam.side}
          onUpdate={(updated) => {
            if (updated.pairId) {
              const paired = matches.find((m) => m.pairId === updated.pairId && m.id !== updated.id);
              if (paired && onBatchUpdateMatches) {
                const pairedUpdated = {
                  ...paired,
                  homeTeamId: updated.awayTeamId,
                  awayTeamId: updated.homeTeamId,
                  homeScore: 0,
                  awayScore: 0,
                  played: false,
                  homePenalties: undefined,
                  awayPenalties: undefined,
                  homeExtraTime: undefined,
                  awayExtraTime: undefined,
                };
                const newMatches = matches.map((m) => {
                  if (m.id === updated.id) return updated;
                  if (m.id === pairedUpdated.id) return pairedUpdated;
                  return m;
                });
                onBatchUpdateMatches(newMatches);
                return;
              }
            }
            onUpdateMatch(updated);
          }}
          onClose={() => setEditingTeam(null)}
        />
      )}
    </div>
  );
}

function TeamRow({
  team,
  score,
  isWinner,
  borderBottom,
  onEditTeam,
  hideEdit,
}: {
  team?: Team;
  score?: number;
  isWinner: boolean;
  borderBottom?: boolean;
  onEditTeam: () => void;
  hideEdit?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between px-3 py-2 transition-colors",
        borderBottom && "border-b border-border/20",
        isWinner && "bg-primary/5",
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-5 h-5 flex items-center justify-start shrink-0">
          {team?.logo ? (
            <img src={team.logo} alt="" className="w-5 h-5 object-contain" />
          ) : (
            <Shield className="w-3.5 h-3.5 text-muted-foreground/50" />
          )}
        </div>
        <span className={cn("text-xs truncate", isWinner ? "font-bold text-foreground" : "text-muted-foreground")}>
          {team?.abbreviation || team?.shortName || "A definir"}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            "text-xs font-mono w-4 text-center",
            score !== undefined
              ? isWinner
                ? "font-bold text-primary"
                : "text-foreground"
              : "text-muted-foreground/30",
          )}
        >
          {score !== undefined ? score : "—"}
        </span>
        {!hideEdit && (
          <Button variant="plain" size="plain"
            data-photo-control="true"
            onClick={(e) => {
              e.stopPropagation();
              onEditTeam();
            }}
            className="p-1 rounded hover:bg-secondary text-muted-foreground/30 hover:text-primary transition-colors"
          >
            <UserPlus className="w-2.5 h-2.5" />
          </Button>
        )}
      </div>
    </div>
  );
}
