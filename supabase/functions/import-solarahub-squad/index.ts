import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { AccessError, callerClient, requireLinkedClub, solaraRequest } from "../_shared/solaraAccess.ts";

Deno.serve(async (req) => {
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const client = callerClient(req);
    const parsed = solaraRequest.required({ teamId: true }).safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply({ error: "Invalid request", fields: parsed.error.flatten().fieldErrors }, 400);
    const access = await requireLinkedClub(client, parsed.data.solarahub_club_id, parsed.data.teamId);
    const solara = createClient(Deno.env.get("SOLARAHUB_URL")!, Deno.env.get("SOLARAHUB_ANON_KEY")!);
    const { data: source, error: fetchError } = await solara.from("players").select("*").eq("club_id", access.clubId);
    if (fetchError) throw fetchError;
    if (!source?.length) return reply({ success: true, message: "Nenhum jogador encontrado", players: [], imported: 0 });
    // Match existing rows only inside this owner's team; never upsert by a global master ID.
    const { data: existing, error: existingError } = await client.from("players").select("id, master_player_id").eq("team_id", access.teamId).eq("user_id", access.user.id);
    if (existingError) throw existingError;
    const byMaster = new Map((existing || []).map((p: any) => [p.master_player_id, p.id]));
    const players = source.map((p: any) => ({
      id: byMaster.get(p.id) || crypto.randomUUID(), user_id: access.user.id, team_id: access.teamId,
      master_player_id: p.id, name: p.name, nationality: p.nationality, position: p.position,
      age: p.age, shirt_number: p.shirt_number, skill: p.habilidade ?? 70, photo_url: p.photo_url, season_year: p.season_year,
    }));
    const { data: imported, error: insertError } = await client.from("players").upsert(players, { onConflict: "id" }).select();
    if (insertError) throw insertError;
    return reply({ success: true, players: imported, imported: imported?.length ?? 0 });
  } catch (error) {
    if (error instanceof AccessError) return reply({ error: error.message }, error.status);
    console.error("Squad import failed");
    return reply({ error: "Unable to import squad" }, 500);
  }
});
