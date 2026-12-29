-- Latest sign-in or session use for one account; null if never seen.
-- auth.sessions.refreshed_at is timestamp without time zone, in UTC.
CREATE OR REPLACE FUNCTION public.auth_last_seen(_user_id uuid)
 RETURNS timestamptz
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path = public
AS $function$
  SELECT GREATEST(
    (SELECT u.last_sign_in_at FROM auth.users u WHERE u.id = _user_id),
    (SELECT max(GREATEST(s.created_at, s.refreshed_at AT TIME ZONE 'UTC'))
     FROM auth.sessions s
     WHERE s.user_id = _user_id)
  );
$function$;

-- Kept off public.users because users can update their own row there.
CREATE TABLE public.internal_account_activity (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  last_active_at timestamptz,
  locked_at timestamptz
);
REVOKE ALL ON public.internal_account_activity FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.internal_account_activity TO authenticated;
GRANT ALL ON public.internal_account_activity TO service_role;
ALTER TABLE public.internal_account_activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Finance and above can view internal account activity"
  ON public.internal_account_activity
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role_or_higher((SELECT auth.uid()), 'finance'::public.app_role)));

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
  )
  UPDATE auth.users au
  SET banned_until = now() + interval '100 years'
  FROM locked
  WHERE au.id = locked.user_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$function$;

CREATE OR REPLACE FUNCTION public.unlock_internal_user(_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  IF NOT public.has_role_or_higher(auth.uid(), 'finance'::app_role) THEN
    RAISE EXCEPTION 'You do not have permission to unlock accounts';
  END IF;
  IF (public.has_role(_user_id, 'admin'::app_role) OR public.has_role(_user_id, 'super_admin'::app_role))
     AND NOT public.has_role_or_higher(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Only an admin can unlock an admin account';
  END IF;
  IF public.is_super_admin(_user_id) AND NOT public.is_super_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only a super admin can unlock a super admin account';
  END IF;

  UPDATE public.internal_account_activity
  SET locked_at = NULL,
      last_active_at = now()
  WHERE user_id = _user_id
    AND locked_at IS NOT NULL;

  IF FOUND THEN
    UPDATE auth.users SET banned_until = NULL WHERE id = _user_id;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.disable_inactive_portal_users()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  affected integer;
BEGIN
  -- Record latest activity first: session rows are deleted on sign-out, so the value must be stored.
  UPDATE public.client_portal_users p
  SET last_active_at = a.active_at
  FROM (
    SELECT c.id,
           GREATEST(
             c.last_active_at,
             c.last_login_at,
             c.created_at,
             public.auth_last_seen(c.auth_user_id)
           ) AS active_at
    FROM public.client_portal_users c
  ) a
  WHERE a.id = p.id
    AND p.last_active_at IS DISTINCT FROM a.active_at;

  UPDATE public.client_portal_users
  SET is_active = false,
      disabled_reason = 'inactivity'
  WHERE is_active = true
    AND last_active_at < now() - interval '365 days';
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.auth_last_seen(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.lock_idle_internal_users() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.disable_inactive_portal_users() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.unlock_internal_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlock_internal_user(uuid) TO authenticated;

SELECT cron.schedule(
  'lock-idle-internal-users-daily',
  '0 3 * * *',
  $$SELECT public.lock_idle_internal_users();$$
);
