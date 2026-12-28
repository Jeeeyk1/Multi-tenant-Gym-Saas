import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { authService, decodeJwt } from '../services/auth.service';
import {
  getAccessToken,
  getSessionUser,
  clearTokens,
  setUnauthorizedHandler,
  setSubscriptionInactiveHandler,
  type SessionUser,
} from '../services/api';
import { forgetPushRegistration, getRegisteredPushToken, registerPushToken } from '../services/push.service';
import { useTheme } from './ThemeContext';
import { gymService } from '../services/gym.service';
import { DARK_COLORS } from '../constants/theme';
import type { AuthUser } from '../types';
import { MEMBER_ROLE, Permission } from '../constants/enums';
import { clearPreferredView } from '../lib/preferred-view';
import { queryClient } from '../lib/query-client';

interface GymInfo {
  gymId: string;
  gymCode: string;
  gymName: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  gymInfo: GymInfo | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isStaff: boolean;
  /** Staff who also have a membership here (e.g. a trainer who trains at the gym) can switch to the member view. */
  isAlsoMember: boolean;
  /** Shows or hides a tool; the API still checks every request. */
  can: (permission: Permission) => boolean;
  subscriptionLocked: boolean;
  /** The last session ended on its own (suspended, removed or expired), not by signing out: sign-in says so. */
  sessionEnded: boolean;
  setGymInfo: (info: GymInfo) => void;
  signIn: (gymCode: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [gymInfo, setGymInfo] = useState<GymInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { setGymTheme, clearGymTheme } = useTheme();
  // ThemeContext's setters are recreated every render; keep the latest in a ref.
  const themeRef = useRef({ setGymTheme, clearGymTheme });
  themeRef.current = { setGymTheme, clearGymTheme };

  /**
   * Loads the signed-in gym's name, colours and logo. Branding is per tenant, so it
   * must come from the gym in the token, never from what an earlier session stored.
   */
  // The gym of the current session; a branding response for any other gym is dropped.
  const sessionGymRef = useRef<string | null>(null);

  const syncGymBranding = useCallback(async (gymId: string | undefined) => {
    if (!gymId) return;
    sessionGymRef.current = gymId;
    try {
      const gym = await gymService.getBranding(gymId);
      if (sessionGymRef.current !== gymId) return;
      await themeRef.current.setGymTheme(
        gym.profile?.primaryColor ?? DARK_COLORS.primary,
        gym.profile?.secondaryColor ?? DARK_COLORS.secondary,
        gym.profile?.logoUrl ?? null,
      );
      setGymInfo((prev) => (prev ? { ...prev, gymName: gym.name, gymCode: gym.code } : prev));
    } catch (err) {
      // Not this user's gym any more: drop the stored branding. When offline, keep what
      // is stored — it was written for this gym by an earlier sync.
      if (sessionGymRef.current !== gymId) return;
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 403 || status === 404) await themeRef.current.clearGymTheme();
    }
  }, []);
  const [subscriptionLocked, setSubscriptionLocked] = useState(false);

  /** `sessionUser` fills in the name and email, which the token doesn't carry; it's ignored if it's someone else. */
  function applyPayload(payload: Record<string, unknown>, sessionUser: SessionUser | null) {
    const known = sessionUser?.id === payload.sub ? sessionUser : null;
    setUser({
      id: payload.sub as string,
      email: known?.email ?? '',
      fullName: known?.fullName ?? '',
      gymId: payload.gymId as string,
      gymCode: payload.gymCode as string,
      roles: (payload.roles as string[]) ?? [],
      permissions: (payload.permissions as string[]) ?? [],
    });
    setGymInfo({
      gymId: payload.gymId as string,
      gymCode: payload.gymCode as string,
      gymName: (payload.gymName as string) ?? '',
    });
  }

  const [sessionEnded, setSessionEnded] = useState(false);

  /**
   * Forgets the session on this device. The state goes first and storage is best effort, so sign-in always shows.
   * Nothing cached for this account (query data, the push registration) carries over to the next one.
   */
  const clearLocalSession = useCallback(async () => {
    sessionGymRef.current = null;
    setUser(null);
    setGymInfo(null);
    setSubscriptionLocked(false);
    queryClient.clear();
    await Promise.allSettled([
      clearTokens(),
      clearPreferredView(),
      forgetPushRegistration(),
      themeRef.current.clearGymTheme(),
    ]);
  }, []);

  const signOut = useCallback(async () => {
    setSessionEnded(false);
    // Sent with logout, which deletes it on the API, so this phone gets no more pushes. Neither call throws.
    const pushToken = await getRegisteredPushToken();
    await authService.logout(pushToken);
    await clearLocalSession();
  }, [clearLocalSession]);

  /** The API ended the session (refresh refused or SESSION_ENDED); there is nothing left to revoke. */
  const endSession = useCallback(async () => {
    setSessionEnded(true);
    await clearLocalSession();
  }, [clearLocalSession]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void endSession();
    });
    setSubscriptionInactiveHandler(() => {
      setSubscriptionLocked(true);
    });
  }, [endSession]);

  const hydrateFromToken = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) {
      setIsLoading(false);
      return;
    }

    const payload = decodeJwt(token);
    const exp = (payload.exp as number) ?? 0;
    const sessionUser = await getSessionUser();

    if (Date.now() / 1000 > exp) {
      let refreshed: boolean;
      try {
        refreshed = await authService.refresh();
      } catch {
        // Offline or the server failed: stay signed in with what the token says. The first request that gets a 401
        // refreshes again once the connection is back.
        applyPayload(payload, sessionUser);
        syncGymBranding(payload.gymId as string | undefined);
        setIsLoading(false);
        return;
      }
      if (!refreshed) {
        await endSession();
        setIsLoading(false);
        return;
      }
      const newToken = await getAccessToken();
      if (!newToken) {
        setIsLoading(false);
        return;
      }
      const newPayload = decodeJwt(newToken);
      applyPayload(newPayload, sessionUser);
      syncGymBranding(newPayload.gymId as string | undefined);
    } else {
      applyPayload(payload, sessionUser);
      syncGymBranding(payload.gymId as string | undefined);
    }

    setIsLoading(false);
  }, [syncGymBranding, endSession]);

  useEffect(() => {
    hydrateFromToken();
  }, [hydrateFromToken]);

  const signIn = async (gymCode: string, email: string, password: string) => {
    const res = await authService.login(gymCode, email, password);
    setSessionEnded(false);
    const payload = decodeJwt(res.accessToken);
    applyPayload(payload, res.user);
    setSubscriptionLocked(false);
    syncGymBranding(payload.gymId as string);
    // Register push token in the background — never block login
    const gymId = payload.gymId as string;
    registerPushToken(gymId).catch(() => {});
  };

  const isStaff = user !== null && !user.roles.every((r) => r === MEMBER_ROLE);
  const isAlsoMember = isStaff && user.roles.includes(MEMBER_ROLE);
  const can = useCallback((permission: Permission) => user?.permissions.includes(permission) ?? false, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        gymInfo,
        isLoading,
        isAuthenticated: user !== null,
        isStaff,
        isAlsoMember,
        can,
        subscriptionLocked,
        sessionEnded,
        setGymInfo,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
