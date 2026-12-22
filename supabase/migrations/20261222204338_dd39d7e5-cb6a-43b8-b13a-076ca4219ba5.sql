ALTER POLICY player_season_stats_select_owner ON public.player_season_stats USING (EXISTS (SELECT 1 FROM public.players p WHERE p.id=player_season_stats.player_id AND p.user_id=(SELECT auth.uid())::text));
DO $$
DECLARE p record; result json; failures integer;
BEGIN
 PERFORM set_config('request.jwt.claims','{}',true);
 IF has_function_privilege('anon','public.update_shared_tournament(text,text,jsonb)','EXECUTE') OR has_function_privilege('anon','public.get_collaborator_role(text,text)','EXECUTE') OR has_function_privilege('anon','public.force_skill_sync_from_master()','EXECUTE') THEN RAISE EXCEPTION 'Anonymous execution must be denied'; END IF;
 IF public.update_shared_tournament('invalid','admin@example.com','{}'::jsonb) THEN RAISE EXCEPTION 'Anonymous result editing accepted'; END IF;
 IF public.get_collaborator_role('invalid','admin@example.com') IS NOT NULL THEN RAISE EXCEPTION 'Anonymous collaborator lookup accepted'; END IF;
 FOR p IN SELECT pt.share_token, pt.visibility, pt.user_id, t.user_id AS tournament_owner FROM public.published_tournaments pt JOIN public.tournaments t ON t.id=pt.tournament_id LOOP
  result := public.get_shared_tournament_full(p.share_token);
  IF (p.visibility <> 'public' OR p.user_id IS DISTINCT FROM p.tournament_owner) AND result IS NOT NULL THEN RAISE EXCEPTION 'Restricted or forged share returned private data'; END IF;
  IF p.visibility = 'public' AND p.user_id=p.tournament_owner AND result IS NULL THEN RAISE EXCEPTION 'Public share no longer readable'; END IF;
  IF (p.visibility <> 'public' OR p.user_id IS DISTINCT FROM p.tournament_owner) AND EXISTS(SELECT 1 FROM public.get_tournament_by_share_token(p.share_token)) THEN RAISE EXCEPTION 'Legacy share reader leaked private data'; END IF;
 END LOOP;
 SELECT count(*) INTO failures FROM pg_policies WHERE schemaname='public' AND tablename='player_season_stats' AND cmd='SELECT' AND qual='true';
 IF failures <> 0 THEN RAISE EXCEPTION 'Statistics still publicly readable'; END IF;
END $$;