import type { Socket } from 'socket.io-client';
import { ApiError } from '@/services/api-client';

export const SESSION_EVENTS = {
  INVALIDATED: 'session.invalidated',
  EXPIRED: 'session.expired',
} as const;

interface SessionActions {
  refresh: () => Promise<string>;
  logout: (passwordChanged?: boolean) => Promise<void>;
  setConnectionStatus: (status: 'connected' | 'reconnecting' | 'disconnected') => void;
}

// Reuse the E1 AuthService: tokens stay in memory and the refresh cookie stays HttpOnly.
export function attachSocketSession(socket: Socket, actions: SessionActions): () => void {
  let disposed = false;
  let terminal = false;
  let retried = false;
  let recovering = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retryDelay = 1000;

  const clearRetry = () => {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  };

  const logout = (passwordChanged?: boolean) => {
    if (terminal || disposed) return;
    terminal = true;
    clearRetry();
    socket.disconnect();
    actions.setConnectionStatus('disconnected');
    void (passwordChanged ? actions.logout(true) : actions.logout()).catch(() => undefined);
  };

  const recover = () => {
    if (disposed || terminal || recovering || retryTimer) return;
    if (retried) {
      logout();
      return;
    }
    retried = true;
    recovering = true;
    actions.setConnectionStatus('reconnecting');
    void actions
      .refresh()
      .then((token) => {
        if (disposed || terminal) return;
        socket.auth = { token };
        socket.connect();
      })
      .catch((error: unknown) => {
        if (disposed || terminal) return;
        // A transport outage is not evidence that the refresh session was revoked.
        // Keep the expired socket offline and retry auth before reconnecting.
        if (
          error instanceof ApiError &&
          (error.statusCode === 0 || error.statusCode === 429 || error.statusCode >= 500)
        ) {
          actions.setConnectionStatus('reconnecting');
          retryTimer = setTimeout(() => {
            retryTimer = undefined;
            retried = false;
            recover();
          }, retryDelay);
          retryDelay = Math.min(retryDelay * 2, 10000);
          return;
        }
        logout();
      })
      .finally(() => {
        recovering = false;
      });
  };

  const connected = () => {
    retried = false;
    retryDelay = 1000;
    clearRetry();
  };
  const disconnected = (reason: string) => {
    actions.setConnectionStatus('disconnected');
    // Server disconnect disables Socket.IO automatic reconnection: refresh through E1 first.
    if (reason === 'io server disconnect') recover();
  };
  const connectError = (error: Error) => {
    if (error.message === 'UNAUTHORIZED') recover();
    else actions.setConnectionStatus('reconnecting');
  };
  socket.on('connect', connected);
  socket.on('disconnect', disconnected);
  socket.on('connect_error', connectError);
  const invalidated = (payload?: { reason?: string }) =>
    logout(payload?.reason === 'PASSWORD_CHANGED');
  socket.on(SESSION_EVENTS.INVALIDATED, invalidated);
  socket.on(SESSION_EVENTS.EXPIRED, recover);

  return () => {
    disposed = true;
    clearRetry();
    socket.off('connect', connected);
    socket.off('disconnect', disconnected);
    socket.off('connect_error', connectError);
    socket.off(SESSION_EVENTS.INVALIDATED, invalidated);
    socket.off(SESSION_EVENTS.EXPIRED, recover);
  };
}
