import { EventEmitter } from 'node:events';
import { expect, test } from '@playwright/test';
import type { Socket } from 'socket.io-client';
import { attachSocketSession } from '../src/lib/realtime/session-lifecycle';

function fixture() {
  const emitter = new EventEmitter();
  let connects = 0;
  let disconnects = 0;
  let refreshes = 0;
  let logouts = 0;
  let resolve!: (token: string) => void;
  let reject!: (error: Error) => void;
  const refresh = new Promise<string>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  const socket = Object.assign(emitter, {
    auth: { token: 'old' },
    connect: () => {
      connects++;
      return socket;
    },
    disconnect: () => {
      disconnects++;
      return socket;
    },
  });
  const states: string[] = [];
  const cleanup = attachSocketSession(socket as unknown as Socket, {
    refresh: () => {
      refreshes++;
      return refresh;
    },
    logout: () => {
      logouts++;
      return Promise.resolve();
    },
    setConnectionStatus: (state) => states.push(state),
  });
  return {
    socket,
    resolve,
    reject,
    cleanup,
    states,
    stats: () => ({ connects, disconnects, refreshes, logouts }),
  };
}

test('expiry plus server disconnect refreshes once and reconnects with the new E1 access token', async () => {
  const f = fixture();
  f.socket.emit('session.expired', { reason: 'TOKEN_EXPIRED' });
  f.socket.emit('disconnect', 'io server disconnect');
  expect(f.stats().refreshes).toBe(1);
  f.resolve('new-access');
  await expect.poll(() => f.stats().connects).toBe(1);
  expect(f.socket.auth).toEqual({ token: 'new-access' });
  f.cleanup();
});

test('E2 invalidation logs out immediately, never refreshes a revoked session and cancels pending recovery', async () => {
  const f = fixture();
  f.socket.emit('session.expired');
  f.socket.emit('session.invalidated', { reason: 'ROLE_CHANGED' });
  f.socket.emit('disconnect', 'io server disconnect');
  f.resolve('should-not-reconnect');
  await expect.poll(() => f.stats().logouts).toBe(1);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(f.stats()).toEqual({ connects: 0, disconnects: 1, refreshes: 1, logouts: 1 });
  f.cleanup();
  const locked = fixture();
  locked.socket.emit('session.invalidated', { reason: 'ACCOUNT_LOCKED' });
  locked.socket.emit('disconnect', 'io server disconnect');
  expect(locked.stats()).toEqual({ connects: 0, disconnects: 1, refreshes: 0, logouts: 1 });
  locked.cleanup();
});

test('failed refresh logs out and does not reconnect; network disconnect alone does not refresh', async () => {
  const f = fixture();
  f.socket.emit('disconnect', 'transport close');
  expect(f.stats().refreshes).toBe(0);
  f.socket.emit('disconnect', 'io server disconnect');
  f.reject(new Error('UNAUTHORIZED'));
  await expect.poll(() => f.stats().logouts).toBe(1);
  expect(f.stats().connects).toBe(0);
  f.cleanup();
});

test('a disposed provider cannot reconnect after its refresh resolves', async () => {
  const f = fixture();
  f.socket.emit('connect_error', new Error('UNAUTHORIZED'));
  f.cleanup();
  f.resolve('late-token');
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(f.stats().connects).toBe(0);
  expect(f.socket.listenerCount('session.invalidated')).toBe(0);
  expect(f.socket.listenerCount('disconnect')).toBe(0);
});
