REVOKE EXECUTE ON FUNCTION public.verify_age_on_signup() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_age_on_signup() TO service_role;