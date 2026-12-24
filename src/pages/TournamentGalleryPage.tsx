import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/PageContainer";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Trophy } from "lucide-react";
import { useTournamentStore } from "@/store/tournamentStore";
import GalleryView from "@/components/tournament/GalleryView";
import { SeasonRecord } from "@/types/tournament";

export default function TournamentGalleryPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { tournaments, teams, teamHistories, updateTournament } = useTournamentStore();
  const tournament = tournaments.find((t) => t.id === id);

  if (!tournament) {
    return (
      <PageContainer width="padrao" className="text-center py-20">
        <Trophy className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-muted-foreground">Competição não encontrada</p>
        <Button variant="plain" size="plain" onClick={() => navigate("/")} className="text-primary text-sm mt-3 hover:underline">
          Voltar ao início
        </Button>
      </PageContainer>
    );
  }

  const handleUpdateSeasons = (seasons: SeasonRecord[]) => {
    updateTournament(tournament.id, { seasons });
  };

  return (
    <PageContainer width="padrao" className="">
      <div className="flex items-center gap-4 mb-6">
        <Button variant="plain" size="plain" onClick={() => navigate(`/tournament/${id}`)} className="text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <PageHeader title={<>Galeria de Campeões — {tournament.name}</>} />
      </div>

      <GalleryView
        seasons={tournament.seasons || []}
        teams={teams}
        teamHistories={teamHistories}
        tournamentName={tournament.name}
        onUpdateSeasons={handleUpdateSeasons}
      />
    </PageContainer>
  );
}
