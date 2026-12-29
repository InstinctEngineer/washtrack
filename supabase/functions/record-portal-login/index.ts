import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const token = authHeader.replace('Bearer ', '');
    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const uid = userData.user.id;

    const { data: portal } = await admin
      .from('client_portal_users')
      .select('id, is_active, disabled_reason, approval_status, onboarding_completed')
      .eq('auth_user_id', uid)
      .maybeSingle();

    if (!portal) {
      return new Response(JSON.stringify({ status: 'not_portal' }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // The inactivity rule lives only in public.disable_inactive_portal_users().
    if (!portal.is_active) {
      // Revoke all sessions for this user
      try { await admin.auth.admin.signOut(token, 'global'); } catch (_) { /* ignore */ }
      return new Response(JSON.stringify({ status: 'disabled', reason: portal.disabled_reason }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await admin
      .from('client_portal_users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', portal.id);

    return new Response(JSON.stringify({
      status: 'ok',
      approval_status: portal.approval_status,
      onboarding_completed: portal.onboarding_completed,
    }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
