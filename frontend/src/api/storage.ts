import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_KEY = 'labassist.accessToken';
const REFRESH_KEY = 'labassist.refreshToken';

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
    return;
  }
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
  ]);
}
