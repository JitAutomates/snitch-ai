-- The existing profiles_protect trigger already protects billing and age fields.
-- Trigger functions cannot be called as ordinary functions by another trigger.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.profiles'::regclass AND tgname = 'profiles_protect' AND tgfoid = 'public.protect_profile_fields()'::regprocedure AND tgenabled = 'O') THEN
    RAISE EXCEPTION 'Expected profile protection trigger is missing';
  END IF;
END;
$$;
DROP TRIGGER IF EXISTS trg_protect_profile_billing ON public.profiles;

-- Exercise the remaining protection using temporary rows, never real accounts.
DO $$
DECLARE
  saved_claims text := current_setting('request.jwt.claims', true);
  saved_role text := current_setting('request.jwt.claim.role', true);
  test_id uuid := gen_random_uuid();
  actual_customer text;
  actual_plan text;
BEGIN
  CREATE TEMP TABLE checkout_profile_protection_test (LIKE public.profiles INCLUDING DEFAULTS) ON COMMIT DROP;
  CREATE TRIGGER checkout_profile_protection BEFORE INSERT OR UPDATE ON checkout_profile_protection_test FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO checkout_profile_protection_test(id, plan) VALUES (test_id, 'free');
  UPDATE checkout_profile_protection_test SET stripe_customer_id = 'cus_checkout_regression' WHERE id = test_id;
  SELECT stripe_customer_id INTO actual_customer FROM checkout_profile_protection_test WHERE id = test_id;
  IF actual_customer IS DISTINCT FROM 'cus_checkout_regression' THEN
    RAISE EXCEPTION 'Trusted Stripe customer saving failed';
  END IF;
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  UPDATE checkout_profile_protection_test SET stripe_customer_id = 'cus_forged', plan = 'premium' WHERE id = test_id;
  SELECT stripe_customer_id, plan INTO actual_customer, actual_plan FROM checkout_profile_protection_test WHERE id = test_id;
  IF actual_customer IS DISTINCT FROM 'cus_checkout_regression' OR actual_plan IS DISTINCT FROM 'free' THEN
    RAISE EXCEPTION 'User billing protection failed';
  END IF;
  PERFORM set_config('request.jwt.claims', coalesce(saved_claims, ''), true);
  PERFORM set_config('request.jwt.claim.role', coalesce(saved_role, ''), true);
END;
$$;