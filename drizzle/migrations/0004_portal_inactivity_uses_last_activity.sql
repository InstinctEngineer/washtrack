ALTER TABLE public.client_portal_users ADD COLUMN IF NOT EXISTS last_active_at timestamptz;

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
  -- auth.sessions.refreshed_at is timestamp without time zone, in UTC.
  UPDATE public.client_portal_users p
  SET last_active_at = a.active_at
  FROM (
    SELECT c.id,
           GREATEST(
             c.last_active_at,
             c.last_login_at,
             c.created_at,
             u.last_sign_in_at,
             (SELECT max(GREATEST(s.created_at, s.refreshed_at AT TIME ZONE 'UTC'))
              FROM auth.sessions s
              WHERE s.user_id = c.auth_user_id)
           ) AS active_at
    FROM public.client_portal_users c
    LEFT JOIN auth.users u ON u.id = c.auth_user_id
  ) a
  WHERE a.id = p.id
    AND p.last_active_at IS DISTINCT FROM a.active_at;

  UPDATE public.client_portal_users
  SET is_active = false,
      disabled_reason = 'inactivity_90d'
  WHERE is_active = true
    AND last_active_at < now() - interval '90 days';
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$function$;

-- One-time backfill; disables no one.
UPDATE public.client_portal_users p
SET last_active_at = a.active_at
FROM (
  SELECT c.id,
         GREATEST(
           c.last_active_at,
           c.last_login_at,
           c.created_at,
           u.last_sign_in_at,
           (SELECT max(GREATEST(s.created_at, s.refreshed_at AT TIME ZONE 'UTC'))
            FROM auth.sessions s
            WHERE s.user_id = c.auth_user_id)
         ) AS active_at
  FROM public.client_portal_users c
  LEFT JOIN auth.users u ON u.id = c.auth_user_id
) a
WHERE a.id = p.id
  AND p.last_active_at IS DISTINCT FROM a.active_at;