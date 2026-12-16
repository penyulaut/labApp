import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ApiError,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  initAuthTokens,
  setAuthTokens,
  setOnUnauthorized,
} from '@/api/client';
import { authApi } from '@/api/endpoints';
import { subscribeRealtime } from '@/api/realtime';
import { getStoredUser, saveStoredUser } from '@/api/storage';
import type { ApiSchedule, User } from '@/api/types';

type LabAssistContextValue = {
  user: User | null;
  accessToken: string | null;
  isHydrating: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (identity: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  updateUser: (nextUser: User) => Promise<void>;
  dataVersion: number;
  bumpDataVersion: () => void;
  selectedSchedule: ApiSchedule | null;
  setSelectedSchedule: (schedule: ApiSchedule | null) => void;
  evidencePhoto: string | null;
  setEvidencePhoto: (uri: string | null) => void;
};

const LabAssistContext = createContext<LabAssistContextValue | null>(null);

export function LabAssistProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isHydrating, setIsHydrating] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [selectedSchedule, setSelectedSchedule] = useState<ApiSchedule | null>(null);
  const [evidencePhoto, setEvidencePhoto] = useState<string | null>(null);
  const hasAuthenticatedSessionRef = useRef(false);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((current) => current + 1);
  }, []);

  const updateUser = useCallback(async (nextUser: User) => {
    setUser(nextUser);
    await saveStoredUser(nextUser);
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      if (hasAuthenticatedSessionRef.current) {
        setSessionNotice('Sesi Anda telah berakhir. Silakan masuk kembali.');
      }
      hasAuthenticatedSessionRef.current = false;
      setUser(null);
      setAccessToken(null);
      setSelectedSchedule(null);
    });

    let active = true;
    (async () => {
      try {
        const [stored, cachedUser] = await Promise.all([
          initAuthTokens(),
          getStoredUser(),
        ]);
        if (!stored.accessToken && !stored.refreshToken) {
          return;
        }
        hasAuthenticatedSessionRef.current = true;
        if (active && cachedUser) {
          setUser(cachedUser);
          setAccessToken(stored.accessToken);
          setIsHydrating(false);
        }
        const me = await authApi.me();
        await saveStoredUser(me);
        if (active) {
          hasAuthenticatedSessionRef.current = true;
          setUser(me);
          setAccessToken(getAccessToken());
        }
      } catch (err) {
        const isAuthFailure =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        if (isAuthFailure || !(await getStoredUser())) {
          if (isAuthFailure && hasAuthenticatedSessionRef.current) {
            setSessionNotice('Sesi Anda telah berakhir. Silakan masuk kembali.');
          }
          hasAuthenticatedSessionRef.current = false;
          await clearAuthTokens();
          if (active) {
            setUser(null);
            setAccessToken(null);
          }
        }
      } finally {
        if (active) {
          setIsHydrating(false);
        }
      }
    })();

    return () => {
      active = false;
      setOnUnauthorized(null);
    };
  }, []);

  const login = useCallback(async (identity: string, password: string) => {
    const session = await authApi.login({ identity: identity.trim(), password });
    await Promise.all([
      setAuthTokens(session.accessToken, session.refreshToken),
      saveStoredUser(session.user),
    ]);
    hasAuthenticatedSessionRef.current = true;
    setSessionNotice(null);
    setUser(session.user);
    setAccessToken(session.accessToken);
    setDataVersion((current) => current + 1);
    return session.user;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    hasAuthenticatedSessionRef.current = false;
    setSessionNotice(null);
    try {
      if (getAccessToken()) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Ignore network/token errors during logout; clear local session regardless.
    } finally {
      await clearAuthTokens();
      setUser(null);
      setAccessToken(null);
      setSelectedSchedule(null);
      setEvidencePhoto(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const me = await authApi.me();
      await saveStoredUser(me);
      setUser(me);
      setAccessToken(getAccessToken());
      return me;
    } catch {
      return null;
    }
  }, []);

  const currentUserId = user?.id ?? null;
  useEffect(() => {
    if (!currentUserId) return;
    return subscribeRealtime((topic) => {
      setDataVersion((current) => current + 1);
      if (topic === 'users') {
        void refreshUser();
      }
    });
  }, [currentUserId, refreshUser]);

  const value = useMemo(
    () => ({
      user,
      accessToken,
      isHydrating,
      sessionNotice,
      clearSessionNotice,
      login,
      logout,
      refreshUser,
      updateUser,
      dataVersion,
      bumpDataVersion,
      selectedSchedule,
      setSelectedSchedule,
      evidencePhoto,
      setEvidencePhoto,
    }),
    [
      accessToken,
      bumpDataVersion,
      clearSessionNotice,
      dataVersion,
      evidencePhoto,
      isHydrating,
      login,
      logout,
      refreshUser,
      selectedSchedule,
      sessionNotice,
      updateUser,
      user,
    ],
  );

  return <LabAssistContext.Provider value={value}>{children}</LabAssistContext.Provider>;
}

export function useLabAssist() {
  const context = useContext(LabAssistContext);
  if (!context) {
    throw new Error('useLabAssist must be used inside LabAssistProvider');
  }
  return context;
}
