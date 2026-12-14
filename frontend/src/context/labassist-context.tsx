import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  initAuthTokens,
  setAuthTokens,
  setOnUnauthorized,
} from '@/api/client';
import { authApi } from '@/api/endpoints';
import type { ApiSchedule, User } from '@/api/types';

type LabAssistContextValue = {
  user: User | null;
  accessToken: string | null;
  isHydrating: boolean;
  login: (identity: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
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
  const [dataVersion, setDataVersion] = useState(0);
  const [selectedSchedule, setSelectedSchedule] = useState<ApiSchedule | null>(null);
  const [evidencePhoto, setEvidencePhoto] = useState<string | null>(null);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((current) => current + 1);
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      setUser(null);
      setAccessToken(null);
      setSelectedSchedule(null);
    });

    let active = true;
    (async () => {
      try {
        const stored = await initAuthTokens();
        if (!stored.accessToken && !stored.refreshToken) {
          return;
        }
        const me = await authApi.me();
        if (active) {
          setUser(me);
          setAccessToken(getAccessToken());
        }
      } catch {
        await clearAuthTokens();
        if (active) {
          setUser(null);
          setAccessToken(null);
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
    await setAuthTokens(session.accessToken, session.refreshToken);
    setUser(session.user);
    setAccessToken(session.accessToken);
    setDataVersion((current) => current + 1);
    return session.user;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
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
      setUser(me);
      setAccessToken(getAccessToken());
      return me;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      accessToken,
      isHydrating,
      login,
      logout,
      refreshUser,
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
      dataVersion,
      evidencePhoto,
      isHydrating,
      login,
      logout,
      refreshUser,
      selectedSchedule,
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
