import { Platform } from 'react-native';

import { apiRequest } from './client';
import { API_BASE_URL } from './config';

const RECONNECT_DELAYS_MS = [2000, 5000, 10000, 20000];
const NATIVE_POLL_MS = 20000;

export function subscribeRealtime(onEvent: (topic: string) => void): () => void {
  let stopped = false;

  if (Platform.OS !== 'web' || typeof EventSource === 'undefined') {
    const pollTimer = setInterval(() => {
      if (!stopped) onEvent('poll');
    }, NATIVE_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(pollTimer);
    };
  }

  let source: EventSource | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryAttempt = 0;

  const closeSource = () => {
    if (source) {
      source.close();
      source = null;
    }
  };

  const clearRetry = () => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (stopped || retryTimer) return;
    const delay =
      RECONNECT_DELAYS_MS[Math.min(retryAttempt, RECONNECT_DELAYS_MS.length - 1)];
    retryAttempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void connect();
    }, delay);
  };

  async function connect() {
    if (stopped) return;
    clearRetry();
    closeSource();

    try {
      const { ticket } = await apiRequest<{ ticket: string }>('/events/ticket', {
        method: 'POST',
      });
      if (stopped || !ticket) return;

      const stream = new EventSource(
        `${API_BASE_URL}/events?ticket=${encodeURIComponent(ticket)}`,
      );
      source = stream;

      stream.onopen = () => {
        retryAttempt = 0;
      };

      stream.addEventListener('update', (event: MessageEvent) => {
        if (stopped) return;
        try {
          const parsed = JSON.parse(String(event.data || '{}')) as { topic?: string };
          onEvent(parsed.topic || 'update');
        } catch {
          onEvent('update');
        }
      });

      stream.onerror = () => {
        if (stopped) return;
        closeSource();
        scheduleReconnect();
      };
    } catch {
      scheduleReconnect();
    }
  }

  const handleVisibility = () => {
    if (stopped || typeof document === 'undefined') return;
    if (document.visibilityState === 'visible') {
      onEvent('visibility');
      if (!source || source.readyState === EventSource.CLOSED) {
        retryAttempt = 0;
        void connect();
      }
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  void connect();

  return () => {
    stopped = true;
    clearRetry();
    closeSource();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };
}
