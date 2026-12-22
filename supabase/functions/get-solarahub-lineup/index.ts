import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { AccessError, callerClient, requireLinkedClub, solaraRequest } from "../_shared/solaraAccess.ts";

Deno.serve(async (req) => {
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const client = callerClient(req);
    const parsed = solaraRequest.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply({ error: "Invalid request", fields: parsed.error.flatten().fieldErrors }, 400);
    const access = await requireLinkedClub(client, parsed.data.solarahub_club_id, parsed.data.teamId);
    const solara = createClient(Deno.env.get("SOLARAHUB_URL")!, Deno.env.get("SOLARAHUB_ANON_KEY")!);
    const { data, error } = await solara.from("clubs").select("lineup").eq("id", access.clubId).maybeSingle();
    if (error) throw error;
    return reply({ lineup: data?.lineup ?? null });
  } catch (error) {
    if (error instanceof AccessError) return reply({ error: error.message }, error.status);
    console.error("Lineup request failed");
    return reply({ error: "Unable to load lineup" }, 500);
  }
});
