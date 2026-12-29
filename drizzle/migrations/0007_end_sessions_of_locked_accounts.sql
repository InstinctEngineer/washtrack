-- Ends every session of a portal account as soon as it is disabled, by the nightly job or by hand,
-- so installed apps fall back to sign-in instead of looping.
CREATE OR REPLACE FUNCTION public.end_disabled_portal_sessions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  DELETE FROM auth.sessions WHERE user_id = NEW.auth_user_id;
  RETURN NULL;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.end_disabled_portal_sessions() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_end_disabled_portal_sessions
  AFTER UPDATE OF is_active ON public.client_portal_users
  FOR EACH ROW
  WHEN (OLD.is_active AND NOT NEW.is_active)
  EXECUTE FUNCTION public.end_disabled_portal_sessions();

CREATE OR REPLACE FUNCTION public.lock_idle_internal_users()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  affected integer;
BEGIN
  -- Record latest activity first: session rows are deleted on sign-out, so the value must be stored.
  INSERT INTO public.internal_account_activity AS a (user_id, last_active_at)
  SELECT u.id, GREATEST(u.created_at, public.auth_last_seen(u.id))
  FROM public.users u
  ON CONFLICT (user_id) DO UPDATE
    SET last_active_at = GREATEST(a.last_active_at, EXCLUDED.last_active_at);

  -- Block sign-in at the auth level. users.is_active is left alone because it drives payroll lists.
  WITH locked AS (
    UPDATE public.internal_account_activity a
    SET locked_at = now()
    FROM public.users u
    WHERE u.id = a.user_id
      AND u.is_active = true
      AND a.locked_at IS NULL
      AND a.last_active_at < now() - interval '90 days'
    RETURNING a.user_id
  ), signed_out AS (
    DELETE FROM auth.sessions s
    USING locked
    WHERE s.user_id = locked.user_id
  )
  UPDATE auth.users au
  SET banned_until = now() + interval '100 years'
  FROM locked
  WHERE au.id = locked.user_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$function$;

-- One-time: end sessions of portal accounts that are already disabled.
DELETE FROM auth.sessions s
USING public.client_portal_users c
WHERE c.auth_user_id = s.user_id
  AND c.is_active = false;
