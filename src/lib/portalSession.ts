import { supabase } from '@/integrations/supabase/client';

/** Signs a disabled portal account out and returns the office phone, or null when none is set. */
export const endDisabledPortalSession = async (): Promise<string | null> => {
  let phone: string | null = null;
  try {
    // Read first: the setting is only visible while signed in.
    const { data } = await supabase
      .from('system_settings')
      .select('setting_value')
      .eq('setting_key', 'portal_support_phone')
      .maybeSingle();
    phone = data?.setting_value?.trim() || null;
    await supabase.auth.signOut();
  } catch (error) {
    // Never keep the caller from explaining why the account is disabled.
    console.error('Error ending disabled portal session:', error);
  }
  return phone;
};
