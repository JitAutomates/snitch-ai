CREATE OR REPLACE FUNCTION public.verify_age_on_signup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bd date;
BEGIN
  IF NEW.raw_user_meta_data ? 'birth_date' THEN
    bd := (NEW.raw_user_meta_data->>'birth_date')::date;
    IF bd IS NULL OR bd > ((now() AT TIME ZONE 'UTC')::date - interval '13 years') THEN
      RAISE EXCEPTION 'You must be 13 or older to use Snitch';
    END IF;
    NEW.raw_user_meta_data := (NEW.raw_user_meta_data - 'birth_date') || '{"age_verified": true}'::jsonb;
  END IF;
  RETURN NEW;
END $$;