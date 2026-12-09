CREATE OR REPLACE FUNCTION public.reserve_brief_generation(p_user_id uuid, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.brief_generation_limits; t timestamptz := clock_timestamp(); d date := (t AT TIME ZONE 'UTC')::date; regen boolean; premium boolean; ticket uuid := gen_random_uuid();
BEGIN
 IF p_reason NOT IN ('manual','onboarding','daily') THEN RAISE EXCEPTION 'Invalid reason'; END IF;
 INSERT INTO public.brief_generation_limits(user_id) VALUES(p_user_id) ON CONFLICT DO NOTHING;
 SELECT * INTO s FROM public.brief_generation_limits WHERE user_id=p_user_id FOR UPDATE;
 SELECT EXISTS(SELECT 1 FROM public.briefs WHERE user_id=p_user_id AND day=d) INTO regen;
 -- Match effectivePlanFromRow: a subscription or a strictly unexpired trial.
 SELECT plan='premium' AND (coalesce(stripe_subscription_id <> '', false) OR coalesce(plan_renews_at > t, false)) INTO premium FROM public.profiles WHERE id=p_user_id;
 IF (p_reason = 'manual' OR (regen AND p_reason <> 'daily')) AND NOT coalesce(premium,false) THEN RETURN jsonb_build_object('allowed',false,'status',403,'error','Brief regeneration requires Premium.'); END IF;
 IF s.reserved_until > t THEN RETURN jsonb_build_object('allowed',false,'status',429,'error','A brief is already generating. Please wait.','retry_after',greatest(1,ceil(extract(epoch FROM s.reserved_until-t)))); END IF;
 IF s.last_generated_at + interval '3 minutes' > t THEN RETURN jsonb_build_object('allowed',false,'status',429,'error','Please wait 3 minutes after generation before regenerating.','retry_after',greatest(1,ceil(extract(epoch FROM s.last_generated_at+interval '3 minutes'-t)))); END IF;
 IF regen AND p_reason <> 'daily' AND s.usage_day=d AND s.regeneration_count >= 4 THEN RETURN jsonb_build_object('allowed',false,'status',429,'error','You have used all 4 brief regenerations for today (UTC).','retry_after',greatest(1,ceil(extract(epoch FROM ((d+1)::timestamp AT TIME ZONE 'UTC')-t)))); END IF;
 UPDATE public.brief_generation_limits SET reservation_id=ticket,reserved_until=t+interval '10 minutes',reserved_regeneration=regen AND p_reason<>'daily',updated_at=t WHERE user_id=p_user_id;
 RETURN jsonb_build_object('allowed',true,'reservation_id',ticket);
END $$;
REVOKE ALL ON FUNCTION public.reserve_brief_generation(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_brief_generation(uuid,text) TO service_role;