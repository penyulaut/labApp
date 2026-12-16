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
import { API_BASE_URL } from '@/api/config';
import { authApi } from '@/api/endpoints';
import { unsubscribeWebPush } from '@/api/push';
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
  const sessionEpochRef = useRef(0);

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
    const startEpoch = sessionEpochRef.current;
    (async () => {
      try {
        const [stored, cachedUser] = await Promise.all([
          initAuthTokens(),
          getStoredUser(),
        ]);
        if (!active || startEpoch !== sessionEpochRef.current) return;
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
        if (!active || startEpoch !== sessionEpochRef.current) return;
        await saveStoredUser(me);
        if (active && startEpoch === sessionEpochRef.current) {
          hasAuthenticatedSessionRef.current = true;
          setUser(me);
          setAccessToken(getAccessToken());
        }
      } catch (err) {
        if (!active || startEpoch !== sessionEpochRef.current) return;
        const isAuthFailure =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        if (isAuthFailure || !(await getStoredUser())) {
          if (isAuthFailure && hasAuthenticatedSessionRef.current) {
            setSessionNotice('Sesi Anda telah berakhir. Silakan masuk kembali.');
          }
          hasAuthenticatedSessionRef.current = false;
          await clearAuthTokens();
          if (active && startEpoch === sessionEpochRef.current) {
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
    sessionEpochRef.current += 1;
    const epoch = sessionEpochRef.current;
    hasAuthenticatedSessionRef.current = false;
    await clearAuthTokens();
    const session = await authApi.login({ identity: identity.trim(), password });
    if (epoch !== sessionEpochRef.current) {
      return session.user;
    }
    await Promise.all([
      setAuthTokens(session.accessToken, session.refreshToken),
      saveStoredUser(session.user),
    ]);
    hasAuthenticatedSessionRef.current = true;
    setSessionNotice(null);
    setSelectedSchedule(null);
    setEvidencePhoto(null);
    setUser(session.user);
    setAccessToken(session.accessToken);
    setDataVersion((current) => current + 1);
    return session.user;
  }, []);

  const logout = useCallback(async () => {
    sessionEpochRef.current += 1;
    const prevAccess = getAccessToken();
    const prevRefresh = getRefreshToken();
    hasAuthenticatedSessionRef.current = false;
    setSessionNotice(null);
    setUser(null);
    setAccessToken(null);
    setSelectedSchedule(null);
    setEvidencePhoto(null);
    setDataVersion(0);
    await unsubscribeWebPush();
    await clearAuthTokens();
    if (prevAccess && prevRefresh) {
      void fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${prevAccess}`,
        },
        cache: 'no-store',
        body: JSON.stringify({ refreshToken: prevRefresh }),
      }).catch(() => {});
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const epoch = sessionEpochRef.current;
    try {
      const me = await authApi.me();
      if (epoch !== sessionEpochRef.current) return null;
      await saveStoredUser(me);
      if (epoch !== sessionEpochRef.current) return null;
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
