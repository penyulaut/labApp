import { API_BASE_URL, resolveMediaUrl } from './config';
import { clearStoredTokens, getStoredTokens, saveStoredTokens } from './storage';
import type { AuthSession } from './types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let accessTokenMemory: string | null = null;
let refreshTokenMemory: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setOnUnauthorized(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export function getRefreshToken(): string | null {
  return refreshTokenMemory;
}

export async function initAuthTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const stored = await getStoredTokens();
  accessTokenMemory = stored.accessToken;
  refreshTokenMemory = stored.refreshToken;
  return stored;
}

export async function setAuthTokens(accessToken: string, refreshToken: string): Promise<void> {
  accessTokenMemory = accessToken;
  refreshTokenMemory = refreshToken;
  await saveStoredTokens(accessToken, refreshToken);
}

export async function clearAuthTokens(): Promise<void> {
  accessTokenMemory = null;
  refreshTokenMemory = null;
  await clearStoredTokens();
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const token = refreshTokenMemory;
    if (!token) {
      await clearAuthTokens();
      unauthorizedHandler?.();
      return null;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: token }),
      });

      if (!response.ok) {
        await clearAuthTokens();
        unauthorizedHandler?.();
        return null;
      }

      const payload = (await response.json()) as { data?: AuthSession };
      const session = payload.data;
      if (!session?.accessToken || !session?.refreshToken) {
        await clearAuthTokens();
        unauthorizedHandler?.();
        return null;
      }

      await setAuthTokens(session.accessToken, session.refreshToken);
      return session.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  auth?: boolean;
  query?: Record<string, string | number | undefined | null>;
};

function buildUrl(
  path: string,
  query?: Record<string, string | number | undefined | null>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = `${API_BASE_URL}${normalizedPath}`;
  if (!query) return base;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && String(value) !== '') {
      params.append(key, String(value));
    }
  }
  const queryString = params.toString();
  return queryString ? `${base}?${queryString}` : base;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, formData, auth = true, query } = options;
  const url = buildUrl(path, query);

  const execute = async (tokenOverride?: string | null) => {
    const headers: Record<string, string> = {};
    const token = tokenOverride !== undefined ? tokenOverride : accessTokenMemory;
    if (auth && token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let requestBody: BodyInit | undefined;
    if (formData) {
      requestBody = formData;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      requestBody = JSON.stringify(body);
    }

    return fetch(url, {
      method,
      headers,
      body: requestBody,
    });
  };

  let response: Response;
  try {
    response = await execute();
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
    );
  }

  if (response.status === 401 && auth && refreshTokenMemory) {
    const freshToken = await refreshAccessToken();
    if (freshToken) {
      try {
        response = await execute(freshToken);
      } catch {
        throw new ApiError(
          0,
          'NETWORK_ERROR',
          'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
        );
      }
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const payload = isJson
    ? ((await response.json().catch(() => null)) as {
        data?: T;
        error?: { code?: string; message?: string };
      } | null)
    : null;

  if (!response.ok) {
    const code = payload?.error?.code || 'REQUEST_FAILED';
    const message =
      payload?.error?.message || `Permintaan gagal dengan status ${response.status}.`;
    if (response.status === 401 && auth) {
      await clearAuthTokens();
      unauthorizedHandler?.();
    }
    throw new ApiError(response.status, code, message);
  }

  return (payload?.data as T) ?? (undefined as T);
}

export async function apiFetchBlob(path: string): Promise<Blob> {
  const url = resolveMediaUrl(path);

  const execute = (tokenOverride?: string | null) => {
    const headers: Record<string, string> = {};
    const token = tokenOverride !== undefined ? tokenOverride : accessTokenMemory;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return fetch(url, { method: 'GET', headers });
  };

  let response: Response;
  try {
    response = await execute();
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Tidak dapat memuat media dari server. Periksa koneksi internet Anda.',
    );
  }

  if (response.status === 401 && refreshTokenMemory) {
    const freshToken = await refreshAccessToken();
    if (freshToken) {
      response = await execute(freshToken);
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      await clearAuthTokens();
      unauthorizedHandler?.();
    }
    throw new ApiError(
      response.status,
      'MEDIA_LOAD_FAILED',
      `Gagal memuat foto (${response.status}).`,
    );
  }

  return response.blob();
}
