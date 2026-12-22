import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

export const solaraRequest = z.object({
  teamId: z.string().trim().min(1).max(200).optional(),
  solarahub_club_id: z.string().uuid(),
});

export class AccessError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// The user-scoped client applies owner RLS before any external request.
export async function requireLinkedClub(client: any, clubId: string, teamId?: string) {
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw new AccessError(401, "Authentication required");
  let query = client.from("club_sync_links").select("tm2_team_id, solarahub_club_id").eq("solarahub_club_id", clubId).eq("sync_enabled", true);
  if (teamId) query = query.eq("tm2_team_id", teamId);
  const { data: links, error: linkError } = await query.limit(1);
  const link = links?.[0];
  if (linkError || !link) throw new AccessError(403, "Club is not linked to your team");
  const { data: team, error: teamError } = await client.from("teams").select("id").eq("id", link.tm2_team_id).eq("user_id", user.id).maybeSingle();
  if (teamError || !team) throw new AccessError(403, "Team access denied");
  return { user, teamId: team.id, clubId: link.solarahub_club_id };
}

export function callerClient(req: Request) {
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) throw new AccessError(401, "Authentication required");
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
