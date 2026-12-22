import { requireLinkedClub, solaraRequest, AccessError } from "./solaraAccess.ts";

function client({ authenticated = true, linked = true, owned = true } = {}) {
  const filters: Record<string, unknown> = {};
  return {
    auth: { getUser: async () => ({ data: { user: authenticated ? { id: "owner" } : null }, error: null }) },
    from(table: string) {
      return {
        select() { return this; },
        eq(key: string, value: unknown) { filters[key] = value; return this; },
        limit: async () => ({ data: linked ? [{ tm2_team_id: "team", solarahub_club_id: "registered" }] : [], error: null }),
        maybeSingle: async () => ({ data: table === "teams" && owned && filters.user_id === "owner" ? { id: "team" } : null, error: null }),
      };
    },
  };
}
async function denied(options: Parameters<typeof client>[0], status: number) {
  try { await requireLinkedClub(client(options), "club", "team"); } catch (error) {
    if (error instanceof AccessError && error.status === status) return;
    throw error;
  }
  throw new Error("Unauthorized request was accepted");
}
Deno.test("Unauthenticated lineup requests are rejected", () => denied({ authenticated: false }, 401));
Deno.test("Unregistered external club requests are rejected", () => denied({ linked: false }, 403));
Deno.test("Another owner's team cannot receive an import", () => denied({ owned: false }, 403));
Deno.test("Linked owner gets only the registered club and team", async () => {
  const result = await requireLinkedClub(client(), "club", "team");
  if (result.clubId !== "registered" || result.teamId !== "team") throw new Error("Untrusted IDs returned");
});
Deno.test("Malformed club IDs are rejected", () => {
  if (solaraRequest.safeParse({ solarahub_club_id: "arbitrary" }).success) throw new Error("Invalid UUID accepted");
});
