import { useReducer, useEffect, useRef, type ReactNode } from 'react';
import type { User, AuthState } from '../types';
import { AuthContext } from './AuthContextType';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import { logger } from '../services/logger';
import { setOfflineCacheUser } from '../services/offlineCache';

const STORAGE_KEY = 'switch-library-auth';

type AuthAction =
  | { type: 'LOGIN_START' }
  | { type: 'SESSION_CHANGED'; user: User | null };

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: true,
};

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'LOGIN_START':
      return { ...state, isLoading: true };
    case 'SESSION_CHANGED':
      return {
        user: action.user,
        isAuthenticated: !!action.user,
        isLoading: false,
      };
    default:
      return state;
  }
}

interface AuthProviderProps {
  children: ReactNode;
}

// Map Supabase user to our User type
function mapSupabaseUser(supabaseUser: { id: string; email?: string; user_metadata?: Record<string, unknown>; created_at?: string }): User {
  const metadata = supabaseUser.user_metadata || {};
  const email = supabaseUser.email || '';
  
  // Don't fetch account_level here - it's only needed on the admin page
  // The useIsAdmin hook will fetch it lazily when needed
  
  // For GitHub OAuth users
  if (metadata.provider_id) {
    return {
      id: supabaseUser.id,
      githubId: (metadata.provider_id as number) || 0,
      login: (metadata.user_name as string) || (metadata.preferred_username as string) || 'user',
      displayName: (metadata.full_name as string) || (metadata.name as string) || 'User',
      avatarUrl: (metadata.avatar_url as string) || '',
      email,
      // accountLevel will be fetched lazily if needed (admin page only)
      createdAt: supabaseUser.created_at || new Date().toISOString(),
    };
  }
  
  // For email/password users
  const username = email.split('@')[0] || 'user';
  return {
    id: supabaseUser.id,
    login: username,
    displayName: (metadata.display_name as string) || username,
    avatarUrl: '',
    email,
    // accountLevel will be fetched lazily if needed (admin page only)
    createdAt: supabaseUser.created_at || new Date().toISOString(),
  };
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [state, dispatch] = useReducer(authReducer, initialState);
  const useSupabase = isSupabaseConfigured();
  const signingOut = useRef(false);

  function setSession(user: User | null) {
    setOfflineCacheUser(user?.id ?? null);
    logger.setUser(user?.id ?? null);
    logger.auth(user ? 'Session restored' : 'Session cleared');
    dispatch({ type: 'SESSION_CHANGED', user });
  }

  useEffect(() => {
    if (useSupabase) {
      // INITIAL_SESSION restores the SDK's persisted session, including offline.
      // A parallel getSession() can complete after a newer sign-out or sign-in.
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (signingOut.current) return;
        if (event === 'SIGNED_OUT' || !session?.user?.id) return setSession(null);
        setSession(mapSupabaseUser(session.user));
      });
      return () => subscription.unsubscribe();
    }

    function restoreDemoSession() {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        const user: User | null = stored ? JSON.parse(stored) : null;
        setSession(typeof user?.id === 'string' && user.id ? user : null);
      } catch (error) {
        logger.error('Failed to check demo auth', error);
        setSession(null);
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY || event.key === null) restoreDemoSession();
    }

    restoreDemoSession();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [useSupabase]);

  const login = async () => {
    if (useSupabase) {
      // Use Supabase GitHub OAuth
      dispatch({ type: 'LOGIN_START' });
      // Build redirect URL properly to avoid malformed URLs
      const baseUrl = import.meta.env.BASE_URL || '/';
      const redirectTo = new URL(baseUrl, window.location.origin).href;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo,
        },
      });
      if (error) {
        console.error('Supabase OAuth error:', error);
        setSession(null);
      }
    } else {
      // Demo mode: Create a mock user for testing
      console.warn('Supabase not configured. Using demo mode.');
      const mockUser: User = {
        id: 'demo-user-' + Date.now(),
        githubId: 12345678,
        login: 'demo-user',
        displayName: 'Demo User',
        avatarUrl: '',
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mockUser));
      setSession(mockUser);
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    if (useSupabase) {
      dispatch({ type: 'LOGIN_START' });
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        console.error('Email login error:', error);
        setSession(null);
        return { error };
      }
      return { error: null };
    } else {
      // Demo mode
      console.warn('Supabase not configured. Using demo mode.');
      const username = email.split('@')[0];
      const mockUser: User = {
        id: 'demo-user-' + Date.now(),
        login: username,
        displayName: username,
        avatarUrl: '',
        email,
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mockUser));
      setSession(mockUser);
      return { error: null };
    }
  };

  const signUpWithEmail = async (email: string, password: string, displayName?: string) => {
    if (useSupabase) {
      dispatch({ type: 'LOGIN_START' });
      const username = email.split('@')[0];
      const finalDisplayName = displayName?.trim() || username;
      const { data, error } = await supabase.auth.signUp({ 
        email, 
        password,
        options: {
          data: {
            display_name: finalDisplayName,
          },
        },
      });
      if (error) {
        console.error('Email signup error:', error);
        setSession(null);
        return { error };
      }
      
      // Check if email confirmation is required
      // If session is null but user exists, email confirmation is needed
      if (data.user && !data.session) {
        setSession(null);
        return { error: null, needsConfirmation: true };
      }

      return { error: null, needsConfirmation: false };
    } else {
      // Demo mode
      console.warn('Supabase not configured. Using demo mode.');
      const username = email.split('@')[0];
      const finalDisplayName = displayName?.trim() || username;
      const mockUser: User = {
        id: 'demo-user-' + Date.now(),
        login: username,
        displayName: finalDisplayName,
        avatarUrl: '',
        email,
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mockUser));
      setSession(mockUser);
      return { error: null, needsConfirmation: false };
    }
  };

  const resetPassword = async (email: string) => {
    if (useSupabase) {
      const redirectTo = new URL(`${import.meta.env.BASE_URL}auth?reset=true`, window.location.origin).href;
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) {
        console.error('Password reset error:', error);
        return { error };
      }
      return { error: null };
    } else {
      console.warn('Supabase not configured. Using demo mode.');
      return { error: null };
    }
  };

  const logout = async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    setSession(null);
    try {
      if (useSupabase) await supabase.auth.signOut();
      else localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      logger.error('Failed to sign out', error);
    } finally {
      signingOut.current = false;
    }
  };

  return (
    <AuthContext.Provider value={{ ...state, login, loginWithEmail, signUpWithEmail, resetPassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
