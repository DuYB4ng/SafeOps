import type { Socket } from 'socket.io-client';

export const SESSION_EVENTS = {
  INVALIDATED: 'session.invalidated',
  EXPIRED: 'session.expired',
} as const;

interface SessionActions {
  refresh: () => Promise<string>;
  logout: () => Promise<void>;
  setConnectionStatus: (status: 'connected' | 'reconnecting' | 'disconnected') => void;
}

// Reuse the E1 AuthService: tokens stay in memory and the refresh cookie stays HttpOnly.
export function attachSocketSession(socket: Socket, actions: SessionActions): () => void {
  let disposed = false;
  let terminal = false;
  let retried = false;
  let recovering = false;

  const logout = () => {
    if (terminal || disposed) return;
    terminal = true;
    socket.disconnect();
    actions.setConnectionStatus('disconnected');
    void actions.logout().catch(() => undefined);
  };

  const recover = () => {
    if (disposed || terminal || recovering) return;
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
      .catch(logout)
      .finally(() => {
        recovering = false;
      });
  };

  const connected = () => {
    retried = false;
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
  socket.on(SESSION_EVENTS.INVALIDATED, logout);
  socket.on(SESSION_EVENTS.EXPIRED, recover);

  return () => {
    disposed = true;
    socket.off('connect', connected);
    socket.off('disconnect', disconnected);
    socket.off('connect_error', connectError);
    socket.off(SESSION_EVENTS.INVALIDATED, logout);
    socket.off(SESSION_EVENTS.EXPIRED, recover);
  };
}
