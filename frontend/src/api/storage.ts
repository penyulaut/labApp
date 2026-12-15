import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { User } from './types';

const ACCESS_KEY = 'labassist.accessToken';
const REFRESH_KEY = 'labassist.refreshToken';
const USER_KEY = 'labassist.user';

export type StoredTokens = {
  accessToken: string | null;
  refreshToken: string | null;
};

function getWebStorage(): Storage | null {
  if (typeof globalThis === 'undefined') return null;
  try {
    return 'localStorage' in globalThis ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export async function getStoredTokens(): Promise<StoredTokens> {
  if (Platform.OS === 'web') {
    const storage = getWebStorage();
    return {
      accessToken: storage?.getItem(ACCESS_KEY) ?? null,
      refreshToken: storage?.getItem(REFRESH_KEY) ?? null,
    };
  }
  const [accessToken, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_KEY),
    SecureStore.getItemAsync(REFRESH_KEY),
  ]);
  return { accessToken, refreshToken };
}

export async function saveStoredTokens(accessToken: string, refreshToken: string): Promise<void> {
  if (Platform.OS === 'web') {
    const storage = getWebStorage();
    storage?.setItem(ACCESS_KEY, accessToken);
    storage?.setItem(REFRESH_KEY, refreshToken);
    return;
  }
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_KEY, accessToken),
    SecureStore.setItemAsync(REFRESH_KEY, refreshToken),
  ]);
}

export async function clearStoredTokens(): Promise<void> {
  if (Platform.OS === 'web') {
    const storage = getWebStorage();
    storage?.removeItem(ACCESS_KEY);
    storage?.removeItem(REFRESH_KEY);
    storage?.removeItem(USER_KEY);
    return;
  }
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}

export async function getStoredUser(): Promise<User | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? getWebStorage()?.getItem(USER_KEY) ?? null
        : await SecureStore.getItemAsync(USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export async function saveStoredUser(user: User): Promise<void> {
  const serialized = JSON.stringify(user);
  if (Platform.OS === 'web') {
    getWebStorage()?.setItem(USER_KEY, serialized);
    return;
  }
  await SecureStore.setItemAsync(USER_KEY, serialized);
}

export async function clearStoredUser(): Promise<void> {
  if (Platform.OS === 'web') {
    getWebStorage()?.removeItem(USER_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(USER_KEY);
}
