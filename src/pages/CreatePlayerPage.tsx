import { PageHeader } from "@/components/PageHeader";
import { PageContainer } from "@/components/PageContainer";
import { useState, useEffect, useMemo } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTournamentStore } from "@/store/tournamentStore";
import { Player } from "@/types/tournament";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Save, Shuffle } from "lucide-react";
import PageTransition from "@/components/PageTransition";
import CountryFlag from "@/components/CountryFlag";
import { toast } from "sonner";
import { COUNTRIES_DATA } from "@/data/countries";
import { randomNameForCountry } from "@/data/playerNames";
import { SKILL_DEFAULT, SKILL_MAX, SKILL_MIN, randomSkill } from "@/lib/playerSkill";

const POSITIONS = [
  "Goleiro",
  "Zagueiro",
  "Lateral Direito",
  "Lateral Esquerdo",
  "Volante",
  "Meia",
  "Meia Atacante",
  "Ponta Direita",
  "Ponta Esquerda",
  "Centroavante",
  "Atacante",
];

function randomNationality() {
  return COUNTRIES_DATA[Math.floor(Math.random() * COUNTRIES_DATA.length)].name;
}
function randomPosition() {
  return POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
}
function randomAge() {
  return Math.floor(Math.random() * (38 - 17 + 1)) + 17;
}
function randomShirt(usedNumbers: number[]) {
  const available = Array.from({ length: 99 }, (_, i) => i + 1).filter((n) => !usedNumbers.includes(n));
  return available.length > 0 ? available[Math.floor(Math.random() * available.length)] : 1;
}

export default function CreatePlayerPage() {
  const { id, teamId: routeTeamId } = useParams<{ id?: string; teamId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { players, teams, addPlayer, updatePlayer } = useTournamentStore();

  const existing = id ? players.find((p) => p.id === id) : undefined;
  const isEdit = !!existing;
  const effectiveTeamId = existing?.teamId || routeTeamId || null;
  const yearFromQuery = searchParams.get("year");
  const seasonYear = existing?.seasonYear ?? (yearFromQuery ? parseInt(yearFromQuery) : undefined);

  const [name, setName] = useState(existing?.name || "");
  const [nationality, setNationality] = useState(existing?.nationality || "");
  const [position, setPosition] = useState(existing?.position || "");
  const [age, setAge] = useState<string>(existing?.age?.toString() || "");
  const [shirtNumber, setShirtNumber] = useState<string>(existing?.shirtNumber?.toString() || "");
  const [skill, setSkill] = useState<string>(existing?.skill?.toString() || String(SKILL_DEFAULT));
  const [saving, setSaving] = useState(false);

  const usedShirtNumbers = useMemo(
    () =>
      players
        .filter((p) => p.teamId === effectiveTeamId && p.id !== existing?.id)
        .map((p) => p.shirtNumber)
        .filter((n): n is number => n != null),
    [players, effectiveTeamId, existing?.id],
  );

  const teamPlayerCount = useMemo(
    () => players.filter((p) => p.teamId === effectiveTeamId && p.id !== existing?.id).length,
    [players, effectiveTeamId, existing?.id],
  );

  useEffect(() => {
    if (existing) {
      setName(existing.name);
      setNationality(existing.nationality || "");
      setPosition(existing.position || "");
      setAge(existing.age?.toString() || "");
      setShirtNumber(existing.shirtNumber?.toString() || "");
      setSkill(existing.skill?.toString() || String(SKILL_DEFAULT));
    }
  }, [existing]);

  const team = teams.find((t) => t.id === effectiveTeamId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("O nome do jogador é obrigatório");
      return;
    }
    const skillVal = skill ? parseInt(skill) : SKILL_DEFAULT;
    if (Number.isNaN(skillVal) || skillVal < SKILL_MIN || skillVal > SKILL_MAX) {
      toast.error(`Habilidade deve estar entre ${SKILL_MIN} e ${SKILL_MAX}`);
      return;
    }
    if (!isEdit && teamPlayerCount >= 30) {
      toast.error("Este clube já atingiu o máximo de 30 jogadores");
      return;
    }

    setSaving(true);
    try {
      if (isEdit && existing) {
        await updatePlayer(existing.id, {
          name: name.trim(),
          nationality: nationality || undefined,
          position: position || undefined,
          age: age ? parseInt(age) : undefined,
          shirtNumber: shirtNumber ? parseInt(shirtNumber) : undefined,
          skill: skillVal,
        });
        toast.success("Jogador atualizado com sucesso");
      } else {
        const newPlayer: Player = {
          id: crypto.randomUUID(),
          name: name.trim(),
          nationality: nationality || undefined,
          position: position || undefined,
          age: age ? parseInt(age) : undefined,
          shirtNumber: shirtNumber ? parseInt(shirtNumber) : undefined,
          skill: skillVal,
          teamId: effectiveTeamId,
          seasonYear: seasonYear,
        };
        await addPlayer(newPlayer);
        toast.success("Jogador criado com sucesso");
      }
      if (effectiveTeamId) navigate(`/squads/team/${effectiveTeamId}`);
      else navigate("/squads");
    } catch {
      toast.error("Erro ao salvar jogador");
    } finally {
      setSaving(false);
    }
  };

  const backPath = effectiveTeamId ? `/squads/team/${effectiveTeamId}` : "/squads";

  return (
    <PageTransition>
      <PageContainer width="estreita" className="space-y-6">
        <Button variant="ghost" onClick={() => navigate(backPath)} className="gap-2">
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Button>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              {team && <TeamLogoSmall src={team.logo} name={team.name} />}
              <PageHeader title={isEdit ? "Editar Jogador" : "Novo Jogador"} />
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Nome */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="name">Nome *</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    onClick={() => setName(randomNameForCountry(nationality || undefined))}
                  >
                    <Shuffle className="w-3 h-3" /> Aleatório
                  </Button>
                </div>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do jogador" />
              </div>

              {/* Nacionalidade */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="nationality">Nacionalidade</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    onClick={() => {
                      const nat = randomNationality();
                      setNationality(nat);
                      setName(randomNameForCountry(nat));
                    }}
                  >
                    <Shuffle className="w-3 h-3" /> Aleatório
                  </Button>
                </div>
                <Select
                  value={nationality}
                  onValueChange={(val) => {
                    setNationality(val);
                    if (!name.trim()) setName(randomNameForCountry(val));
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o país">
                      {nationality && (
                        <span className="flex items-center gap-2">
                          <CountryFlag country={nationality} size={24} />
                          {nationality}
                        </span>
                      )}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {COUNTRIES_DATA.map((c) => (
                      <SelectItem key={c.code} value={c.name}>
                        <span className="flex items-center gap-2">
                          <CountryFlag country={c.name} size={24} />
                          {c.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Posição */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="position">Posição</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={() => setPosition(randomPosition())}
                    >
                      <Shuffle className="w-3 h-3" /> Aleatório
                    </Button>
                  </div>
                  <Select value={position} onValueChange={setPosition}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a posição" />
                    </SelectTrigger>
                    <SelectContent>
                      {POSITIONS.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Idade */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="age">Idade</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={() => setAge(String(randomAge()))}
                    >
                      <Shuffle className="w-3 h-3" /> Aleatório
                    </Button>
                  </div>
                  <Input
                    id="age"
                    type="number"
                    min={16}
                    max={50}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="Ex: 25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Camisa */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="shirt">Nº da Camisa</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={() => setShirtNumber(String(randomShirt(usedShirtNumbers)))}
                    >
                      <Shuffle className="w-3 h-3" /> Aleatório
                    </Button>
                  </div>
                  <Input
                    id="shirt"
                    type="number"
                    min={1}
                    max={99}
                    value={shirtNumber}
                    onChange={(e) => setShirtNumber(e.target.value)}
                    placeholder="Ex: 10"
                  />
                </div>

                {/* Rating */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="skill">Habilidade ({SKILL_MIN} – {SKILL_MAX})</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={() => setSkill(String(randomSkill()))}
                    >
                      <Shuffle className="w-3 h-3" /> Aleatório
                    </Button>
                  </div>
                  <Input
                    id="skill"
                    type="number"
                    min={SKILL_MIN}
                    max={SKILL_MAX}
                    step={1}
                    value={skill}
                    onChange={(e) => setSkill(e.target.value)}
                    placeholder="Ex: 75"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={saving} className="gap-2">
                  <Save className="w-4 h-4" />
                  {saving ? "Salvando..." : isEdit ? "Salvar Alterações" : "Criar Jogador"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </PageContainer>
    </PageTransition>
  );
}

function TeamLogoSmall({ src, name }: { src?: string; name: string }) {
  if (!src) return null;
  return <img src={src} alt={name} className="w-8 h-8 object-contain" />;
}
