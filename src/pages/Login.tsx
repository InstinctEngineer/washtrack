import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Eye } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { logAuthEvent } from '@/lib/activityLogger';
import { getSignInErrorMessage } from '@/lib/accountLock';
import { endDisabledPortalSession } from '@/lib/portalSession';
import { PortalDisabledDialog, type DisabledPortalAccount } from '@/components/PortalDisabledDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { z } from 'zod';
import { getUserHighestRole, getDashboardPath } from '@/lib/roleUtils';
import { useAuth } from '@/contexts/AuthContext';
import esAndDLogo from '@/assets/es-d-logo.png';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters')
});

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [disabledAccount, setDisabledAccount] = useState<DisabledPortalAccount | null>(null);
  const navigate = useNavigate();
  const { user, userRole, isPortalUser, loading: authLoading } = useAuth();

  // Redirect if already authenticated
  useEffect(() => {
    if (!authLoading && user && userRole) {
      navigate(getDashboardPath(userRole), { replace: true });
    } else if (!authLoading && user && isPortalUser && !loading) {
      navigate('/', { replace: true });
    }
  }, [user, userRole, isPortalUser, authLoading, loading, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    // Validate inputs
    const validation = loginSchema.safeParse({ email, password });
    if (!validation.success) {
      setError(validation.error.errors[0].message);
      return;
    }

    setLoading(true);

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        logAuthEvent('auth_login_failed', { 
          email, 
          error: signInError.message,
          error_code: (signInError as any).code,
        });
        throw signInError;
      }

      const needsPasswordChange = data.user.user_metadata?.password_reset_required === true;

      // Fetch user's highest role from user_roles table
      const highestRole = await getUserHighestRole(data.user.id);

      if (!highestRole) {
        // Client portal customers sometimes sign in here
        const { data: portal } = await supabase.functions.invoke('record-portal-login');
        if (portal?.status === 'disabled') {
          const phone = await endDisabledPortalSession();
          setDisabledAccount({ reason: portal.reason ?? null, phone });
          return;
        }
        if (portal?.status === 'ok') {
          navigate('/', { replace: true });
          return;
        }

        logAuthEvent('auth_error', { 
          user_id: data.user.id, 
          email, 
          error: 'No role assigned to user' 
        });
        throw new Error('No role assigned to user');
      }

      logAuthEvent('auth_login', { 
        user_id: data.user.id, 
        email, 
        role: highestRole,
      });

      if (needsPasswordChange) {
        navigate('/change-password', { replace: true });
        return;
      }

      // Redirect to dashboard based on highest role
      navigate(getDashboardPath(highestRole));
    } catch (err: any) {
      setError(getSignInErrorMessage(err, 'Failed to sign in. Please check your credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#1e3a5f] via-[#2d5a87] to-[#2d8cc4] p-4">
      <Helmet>
        <title>Employee Sign In — WashTrack</title>
        <meta name="description" content="Sign in to WashTrack to manage vehicle wash tracking, billing reports, and daily operations." />
        <link rel="canonical" href="https://washtracking.com/login" />
        <meta property="og:title" content="Employee Sign In — WashTrack" />
        <meta property="og:description" content="Sign in to WashTrack to manage vehicle wash tracking, billing reports, and daily operations." />
        <meta property="og:url" content="https://washtracking.com/login" />
      </Helmet>
      <Card className="w-full max-w-md shadow-2xl border-0">
        <CardHeader className="space-y-4 text-center pb-2">
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-lg bg-gradient-to-br from-[#1e3a5f] to-[#2d8cc4] flex items-center justify-center shadow-md">
                <span className="text-white font-bold text-lg">WT</span>
              </div>
              <span className="font-bold text-xl bg-gradient-to-r from-[#1e3a5f] to-[#2d8cc4] bg-clip-text text-transparent">
                WashTrack
              </span>
              <span className="text-sm text-muted-foreground">for</span>
              <img 
                src={esAndDLogo} 
                alt="ES&D Services Inc." 
                className="h-12 w-auto object-contain"
              />
            </div>
          </div>
          <CardDescription className="text-base">
            Sign in to your account to continue
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />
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
            <div className="text-center text-sm text-muted-foreground pt-2">
              External Client?{' '}
              <Link to="/portal/login" className="text-primary underline">Sign in to the client portal</Link>
            </div>
            <div className="text-center text-xs text-muted-foreground">
              <Link to="/privacy" className="underline hover:text-primary">Privacy Policy</Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <PortalDisabledDialog account={disabledAccount} onClose={() => setDisabledAccount(null)} />
    </div>
  );
}
