CREATE OR REPLACE FUNCTION public.get_collaborator_role(p_token text, p_user_email text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT CASE WHEN pt.user_id = auth.uid()::text THEN 'owner' ELSE tc.role END
 FROM public.published_tournaments pt JOIN public.tournaments t ON t.id = pt.tournament_id AND t.user_id = pt.user_id
 JOIN auth.users u ON u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL
 LEFT JOIN public.tournament_collaborators tc ON tc.published_tournament_id = pt.id AND lower(tc.email) = lower(u.email)
 WHERE pt.share_token = p_token AND lower(p_user_email) = lower(u.email) LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_collaborator_role(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_collaborator_role(text,text) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.get_tournament_by_share_token(p_token text) RETURNS SETOF public.tournaments LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT t.* FROM public.tournaments t JOIN public.published_tournaments pt ON pt.tournament_id = t.id AND pt.user_id = t.user_id
 WHERE pt.share_token = p_token AND (pt.visibility = 'public' OR pt.user_id = auth.uid()::text OR public.get_collaborator_role(p_token, auth.jwt()->>'email') IN ('admin','viewer')) LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.get_shared_tournament_full(p_token text) RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tournament public.tournaments; v_pub public.published_tournaments; v_teams json; v_histories json;
BEGIN
 SELECT t.* INTO v_tournament FROM public.get_tournament_by_share_token(p_token) t;
 IF v_tournament.id IS NULL THEN RETURN NULL; END IF;
 SELECT pt.* INTO v_pub FROM public.published_tournaments pt WHERE pt.share_token = p_token AND pt.tournament_id = v_tournament.id AND pt.user_id = v_tournament.user_id LIMIT 1;
 SELECT json_agg(t.*) INTO v_teams FROM public.teams t WHERE t.user_id = v_tournament.user_id;
 SELECT json_agg(h.*) INTO v_histories FROM public.team_histories h WHERE h.user_id = v_tournament.user_id;
 RETURN json_build_object('tournament', row_to_json(v_tournament), 'teams', COALESCE(v_teams,'[]'::json), 'team_histories',COALESCE(v_histories,'[]'::json),'visibility',v_pub.visibility,'owner_id',v_tournament.user_id);
END; $$;
CREATE OR REPLACE FUNCTION public.update_shared_tournament(p_token text, p_user_email text, p_updates jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role text; v_tournament_id text;
BEGIN
 IF auth.uid() IS NULL THEN RETURN false; END IF;
 v_role := public.get_collaborator_role(p_token,p_user_email);
 IF v_role IS NULL OR v_role NOT IN ('owner','admin') THEN RETURN false; END IF;
 SELECT pt.tournament_id INTO v_tournament_id FROM public.published_tournaments pt JOIN public.tournaments t ON t.id=pt.tournament_id AND t.user_id=pt.user_id WHERE pt.share_token=p_token LIMIT 1;
 IF v_tournament_id IS NULL THEN RETURN false; END IF;
 UPDATE public.tournaments SET matches=COALESCE((p_updates->>'matches')::jsonb,matches), settings=COALESCE(p_updates->>'settings',settings), finalized=COALESCE(p_updates->>'finalized',finalized), groups_finalized=COALESCE(p_updates->>'groups_finalized',groups_finalized), seasons=COALESCE((p_updates->>'seasons')::jsonb,seasons), team_ids=COALESCE((p_updates->>'team_ids')::jsonb,team_ids) WHERE id=v_tournament_id;
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.update_shared_tournament(text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_shared_tournament(text,text,jsonb) TO authenticated, service_role;
ALTER FUNCTION public.force_skill_sync_from_master() SECURITY INVOKER;
REVOKE ALL ON FUNCTION public.force_skill_sync_from_master() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.force_skill_sync_from_master() TO authenticated, service_role;
ALTER POLICY published_insert_auth ON public.published_tournaments WITH CHECK (user_id=auth.uid()::text AND EXISTS (SELECT 1 FROM public.tournaments t WHERE t.id=published_tournaments.tournament_id AND t.user_id=auth.uid()::text));
ALTER POLICY published_update_owner ON public.published_tournaments USING (user_id=auth.uid()::text) WITH CHECK (user_id=auth.uid()::text AND EXISTS (SELECT 1 FROM public.tournaments t WHERE t.id=published_tournaments.tournament_id AND t.user_id=auth.uid()::text));
DROP POLICY "Estatísticas visíveis para todos" ON public.player_season_stats;
CREATE POLICY player_season_stats_select_owner ON public.player_season_stats FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.players p WHERE p.id=player_season_stats.player_id AND p.user_id=auth.uid()::text));