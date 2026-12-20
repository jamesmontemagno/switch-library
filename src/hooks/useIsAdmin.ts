import { useState, useEffect } from 'react';
import { useAuth } from './useAuth';
import { useOnlineStatus } from './useOnlineStatus';
import { getFullUserProfile } from '../services/database';
import { logger } from '../services/logger';

/**
 * Hook to check if the current user is an admin user
 * Admin status is determined by:
 * 1. account_level field in the user's profile (database) - fetched lazily
 * 2. VITE_ADMIN_ALLOWLIST environment variable (optional additional security)
 * 
 * Both checks must pass if allowlist is configured:
 * - User must have account_level = 'admin' in database
 * - User ID must be in VITE_ADMIN_ALLOWLIST (if configured)
 * 
 * This hook only fetches account_level when the component using it mounts,
 * avoiding unnecessary database queries during login.
 */
export function useIsAdmin(): { isAdmin: boolean; isChecking: boolean } {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const currentUser = online ? user : null;
  const [result, setResult] = useState<{ user: typeof user; isAdmin: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    async function checkAdminStatus() {
      setResult(null);
      if (!currentUser || !navigator.onLine) return;

      try {
        const profile = await getFullUserProfile(currentUser.id);
        if (!active || !navigator.onLine) return;
        const allowedIds = import.meta.env.VITE_ADMIN_ALLOWLIST?.split(',').map(id => id.trim()).filter(Boolean);
        const isAdmin = profile?.accountLevel === 'admin' && (!allowedIds?.length || allowedIds.includes(currentUser.id));
        setResult({ user: currentUser, isAdmin });
      } catch (error) {
        logger.error('Failed to check admin status', error);
        if (active) setResult({ user: currentUser, isAdmin: false });
      }
    }

    checkAdminStatus();
    return () => { active = false; };
  }, [currentUser]);

  return {
    isAdmin: !!currentUser && result?.user === currentUser && result.isAdmin,
    isChecking: !!currentUser && result?.user !== currentUser,
  };
}
