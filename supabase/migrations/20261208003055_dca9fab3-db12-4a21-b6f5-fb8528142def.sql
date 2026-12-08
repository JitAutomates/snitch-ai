CREATE UNIQUE INDEX IF NOT EXISTS competitors_manual_rank_idx ON public.competitors(user_id, rank) WHERE source = 'manual';
ALTER TABLE public.competitors ADD CONSTRAINT competitors_manual_fields_check CHECK (source <> 'manual' OR (rank BETWEEN 101 AND 103 AND company_url IS NOT NULL AND company_url LIKE 'https://%' AND length(btrim(name)) BETWEEN 1 AND 120));
CREATE OR REPLACE FUNCTION public.add_manual_competitor(p_user_id uuid, p_name text, p_company_url text) RETURNS public.competitors LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_rank smallint; v_row public.competitors;
BEGIN
  PERFORM id FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'profile_not_found'; END IF;
  SELECT slot::smallint INTO v_rank FROM generate_series(101,103) AS slot WHERE NOT EXISTS (SELECT 1 FROM public.competitors WHERE user_id = p_user_id AND source = 'manual' AND rank = slot) ORDER BY slot LIMIT 1;
  IF v_rank IS NULL THEN RAISE EXCEPTION 'manual_competitor_limit'; END IF;
  INSERT INTO public.competitors(user_id, name, company_url, rank, source, resolved_at) VALUES(p_user_id, btrim(p_name), p_company_url, v_rank, 'manual', now()) RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.add_manual_competitor(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_manual_competitor(uuid,text,text) TO service_role;