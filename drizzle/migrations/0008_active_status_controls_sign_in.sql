-- One place for who may change whether an internal account can sign in.
CREATE FUNCTION public.assert_can_manage_sign_in(_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  IF auth.uid() = _user_id THEN
    RAISE EXCEPTION 'You can''t change your own account status';
  END IF;
  IF NOT public.has_role_or_higher(auth.uid(), 'finance'::app_role) THEN
    RAISE EXCEPTION 'You do not have permission to change account access';
  END IF;
  IF (public.has_role(_user_id, 'admin'::app_role) OR public.has_role(_user_id, 'super_admin'::app_role))
     AND NOT public.has_role_or_higher(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Only an admin can change access for an admin account';
  END IF;
  IF public.is_super_admin(_user_id) AND NOT public.is_super_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only a super admin can change access for a super admin account';
  END IF;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.assert_can_manage_sign_in(uuid) FROM PUBLIC, anon, authenticated;

-- CREATE OR REPLACE keeps the existing grants (authenticated and service_role only).
CREATE OR REPLACE FUNCTION public.unlock_internal_user(_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  PERFORM public.assert_can_manage_sign_in(_user_id);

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

-- Makes users.is_active control sign-in.
CREATE FUNCTION public.sync_internal_sign_in()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  -- Users can update their own whole row (password reset flag policy), so without this check
  -- they could reactivate themselves. Service role and SQL have no auth.uid() and are allowed.
  IF auth.uid() IS NOT NULL THEN
    PERFORM public.assert_can_manage_sign_in(NEW.id);
  END IF;

  IF NEW.is_active THEN
    -- Fresh start for the inactivity rule.
    INSERT INTO public.internal_account_activity (user_id, last_active_at, locked_at)
    VALUES (NEW.id, now(), NULL)
    ON CONFLICT (user_id) DO UPDATE
      SET last_active_at = EXCLUDED.last_active_at,
          locked_at = NULL;
    UPDATE auth.users SET banned_until = NULL WHERE id = NEW.id;
  ELSE
    -- Clear any inactivity lock so Unlock can't restore an inactive account.
    UPDATE public.internal_account_activity SET locked_at = NULL WHERE user_id = NEW.id;
    UPDATE auth.users SET banned_until = now() + interval '100 years' WHERE id = NEW.id;
    DELETE FROM auth.sessions WHERE user_id = NEW.id;
  END IF;
  RETURN NULL;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.sync_internal_sign_in() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_sync_internal_sign_in
  AFTER UPDATE OF is_active ON public.users
  FOR EACH ROW
  WHEN (OLD.is_active IS DISTINCT FROM NEW.is_active)
  EXECUTE FUNCTION public.sync_internal_sign_in();
