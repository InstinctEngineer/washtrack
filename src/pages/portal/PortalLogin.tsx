import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Eye } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { getSignInErrorMessage } from '@/lib/accountLock';
import { endDisabledPortalSession } from '@/lib/portalSession';
import { PortalDisabledDialog, type DisabledPortalAccount } from '@/components/PortalDisabledDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { lovable } from '@/integrations/lovable';
import esAndDLogo from '@/assets/es-d-logo.png';


export default function PortalLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [disabledAccount, setDisabledAccount] = useState<DisabledPortalAccount | null>(null);
  const handlingDisabled = useRef(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const navigate = useNavigate();
  const { user, isPortalUser, portalStatus, userRole, loading: authLoading } = useAuth();

  // The dialog lives in this page's state, so it stays open after the sign-out.
  const showDisabledAccount = useCallback(async (reason: string | null) => {
    if (handlingDisabled.current) return;
    handlingDisabled.current = true;
    const phone = await endDisabledPortalSession();
    setDisabledAccount({ reason, phone });
  }, []);

  useEffect(() => {
    if (!authLoading && user && isPortalUser) {
      if (portalStatus?.is_active && portalStatus.approval_status !== 'denied') {
        navigate('/portal/dashboard', { replace: true });
      } else if (portalStatus && !portalStatus.is_active && !loading) {
        // Arrived with a saved session; while signing in, handleLogin explains it instead.
        showDisabledAccount(portalStatus.disabled_reason);
      }
    } else if (!authLoading && user && userRole) {
      navigate('/', { replace: true });
    }
  }, [user, isPortalUser, portalStatus, userRole, authLoading, loading, navigate, showDisabledAccount]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;

      // Call record-portal-login for the disabled-account check and to update last_login_at
      const { data: result, error: recErr } = await supabase.functions.invoke('record-portal-login');
      if (recErr) throw recErr;

      if (result?.status === 'disabled') {
        await showDisabledAccount(result.reason ?? null);
        return;
      }
      if (result?.status === 'not_portal') {
        await supabase.auth.signOut();
        setError('This account is not a client portal account.');
        return;
      }
      const onboarded = (result as any)?.onboarding_completed === true;
      const approval = (result as any)?.approval_status as 'pending' | 'approved' | 'denied' | undefined;
      if (!onboarded) { navigate('/portal/onboarding', { replace: true }); return; }
      if (approval === 'denied') {
        await supabase.auth.signOut();
        setError('Your account was not approved. Please contact our office.');
        return;
      }
      if (approval === 'pending') { navigate('/portal/pending', { replace: true }); return; }
      navigate('/portal/dashboard', { replace: true });
    } catch (err: any) {
      setError(getSignInErrorMessage(err, 'Failed to sign in.'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const result = await lovable.auth.signInWithOAuth('google', {
        redirect_uri: window.location.origin + '/portal/auth/callback',
      });
      if (result.error) {
        setError(result.error.message || 'Google sign-in failed');
        return;
      }
      if (result.redirected) return;
      // Popup flow returned tokens — go to callback to finish portal handshake
      navigate('/portal/auth/callback', { replace: true });
    } catch (e: any) {
      setError(e?.message || 'Google sign-in failed');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#1e3a5f] via-[#2d5a87] to-[#2d8cc4] p-4">
      <Helmet>
        <title>Client Portal Sign In — WashTrack</title>
        <meta name="description" content="Client portal for ES&D Services customers. Sign in to view your facility's wash history and request weekly washes." />
        <link rel="canonical" href="https://washtracking.com/portal/login" />
        <meta property="og:title" content="Client Portal Sign In — WashTrack" />
        <meta property="og:description" content="View your facility's wash history and designate weekly washes." />
        <meta property="og:url" content="https://washtracking.com/portal/login" />
      </Helmet>
      <Card className="w-full max-w-md shadow-2xl border-0">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-3">
            <img
              src={esAndDLogo}
              alt="ES&D Services Inc."
              className="h-14 w-auto object-contain"
            />
          </div>
          <CardTitle className="text-2xl">Client Portal</CardTitle>
          <CardDescription>Sign in to view your wash history</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                  className="pr-10"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-none"
                  onMouseDown={() => setShowPassword(true)}
                  onMouseUp={() => setShowPassword(false)}
                  onMouseLeave={() => setShowPassword(false)}
                  onTouchStart={() => setShowPassword(true)}
                  onTouchEnd={() => setShowPassword(false)}
                  disabled={loading}
                >
                  <Eye size={20} />
                </button>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
            <div className="text-center text-sm text-muted-foreground">
              Need an account?{' '}
              <Link to="/portal/signup" className="text-primary underline">Request access</Link>
            </div>
            <div className="text-center text-xs text-muted-foreground">
              Employee?{' '}
              <Link to="/login" className="underline">Internal sign in</Link>
            </div>
            <div className="text-center text-xs text-muted-foreground">
              <Link to="/privacy" className="underline hover:text-primary">Privacy Policy</Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <PortalDisabledDialog
        account={disabledAccount}
        onClose={() => { handlingDisabled.current = false; setDisabledAccount(null); }}
      />
    </div>
  );
}
