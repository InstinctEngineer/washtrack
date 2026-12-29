import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { User as SupabaseUser, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { User, UserRole, UserLocation } from '@/types/database';
import { getUserHighestRole } from '@/lib/roleUtils';
import { logAuthEvent, setLoggerUser } from '@/lib/activityLogger';

interface AuthContextType {
  user: SupabaseUser | null;
  session: Session | null;
  userProfile: User | null;
  userRole: UserRole | null;
  userLocations: string[];
  isPortalUser: boolean;
  portalStatus: PortalStatus | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;
}

export interface PortalStatus {
  approval_status: 'pending' | 'approved' | 'denied';
  is_active: boolean;
  onboarding_completed: boolean;
  disabled_reason: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userProfile, setUserProfile] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [userLocations, setUserLocations] = useState<string[]>([]);
  const [isPortalUser, setIsPortalUser] = useState(false);
  const [portalStatus, setPortalStatus] = useState<PortalStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const currentUserId = useRef<string | null>(null);

  // We'll handle navigation separately to avoid hook context issues
  const checkPasswordReset = (currentUser: SupabaseUser, profile: User | null) => {
    // Check both auth metadata AND users table for password reset requirement
    const needsReset = 
      currentUser?.user_metadata?.password_reset_required === true ||
      profile?.must_change_password === true;
      
    if (needsReset && window.location.pathname !== '/change-password') {
      window.location.href = '/change-password';
    }
  };

  const fetchUserProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        // Not an internal employee — check portal users
        const { data: portal } = await supabase
          .from('client_portal_users')
          .select('id, approval_status, is_active, onboarding_completed, disabled_reason')
          .eq('auth_user_id', userId)
          .maybeSingle();
        // Signed out meanwhile: don't let this account's status reach the next sign-in
        if (currentUserId.current !== userId) return;
        if (portal) {
          setIsPortalUser(true);
          setPortalStatus({
            approval_status: (portal as any).approval_status ?? 'pending',
            is_active: !!(portal as any).is_active,
            onboarding_completed: !!(portal as any).onboarding_completed,
            disabled_reason: (portal as any).disabled_reason ?? null,
          });
          setUserProfile(null);
          setUserRole(null);
          setUserLocations([]);
        } else {
          throw error;
        }
        return;
      }
      setIsPortalUser(false);
      setPortalStatus(null);
      setUserProfile(data as User);

      // Fetch highest role from user_roles table
      const highestRole = await getUserHighestRole(userId);
      setUserRole(highestRole);

      // Fetch user locations
      // Finance, Admin, and Super Admin get access to ALL locations by default
      if (highestRole && ['finance', 'admin', 'super_admin'].includes(highestRole)) {
        const { data: allLocations, error: allLocError } = await supabase
          .from('locations')
          .select('id')
          .eq('is_active', true);

        if (!allLocError && allLocations) {
          setUserLocations(allLocations.map(l => l.id));
        }
      } else {
        const { data: locationData, error: locationError } = await supabase
          .from('user_locations')
          .select('location_id')
          .eq('user_id', userId);

        if (!locationError && locationData) {
          setUserLocations(locationData.map(ul => ul.location_id));
        }
      }

      // Check if password reset is required
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser) {
        checkPasswordReset(currentUser, data as User);
      }
    } catch (error) {
      console.error('Error fetching user profile:', error);
      setUserProfile(null);
      setUserRole(null);
      setUserLocations([]);
      setIsPortalUser(false);
      setPortalStatus(null);
    } finally {
      // Set loading to false only after profile fetch completes
      setLoading(false);
    }
  };

  const refreshUserProfile = async () => {
    if (user) {
      await fetchUserProfile(user.id);
    }
  };

  useEffect(() => {
    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        currentUserId.current = session?.user?.id ?? null;
        setSession(session);
        setUser(session?.user ?? null);
        
        // Log auth state changes
        if (event === 'SIGNED_OUT') {
          logAuthEvent('auth_logout', { user_id: session?.user?.id });
          setLoggerUser(null);
        } else if (event === 'TOKEN_REFRESHED') {
          logAuthEvent('auth_session_refresh', { user_id: session?.user?.id });
        } else if (event === 'PASSWORD_RECOVERY') {
          logAuthEvent('auth_password_reset', { user_id: session?.user?.id, email: session?.user?.email });
        }
        
        // Fetch user profile when authenticated
        if (session?.user) {
          setLoggerUser(session.user.id);
          setTimeout(() => {
            fetchUserProfile(session.user.id);
          }, 0);
        } else {
          setUserProfile(null);
          setUserRole(null);
          setIsPortalUser(false);
          setPortalStatus(null);
          setLoading(false);
        }
      }
    );

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      currentUserId.current = session?.user?.id ?? null;
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user) {
        fetchUserProfile(session.user.id);
      } else {
        setLoading(false); // Only set loading false when no session
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    logAuthEvent('auth_logout', { user_id: user?.id, email: userProfile?.email });
    await supabase.auth.signOut();
    setLoggerUser(null);
    setUser(null);
    setSession(null);
    setUserProfile(null);
    setUserRole(null);
    setUserLocations([]);
    setIsPortalUser(false);
    setPortalStatus(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, userProfile, userRole, userLocations, isPortalUser, portalStatus, loading, signOut, refreshUserProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
