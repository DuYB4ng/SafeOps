import { io } from 'socket.io-client';
import process from 'node:process';
import console from 'node:console';

const args = process.argv.slice(2);
const url = args[args.indexOf('--url') + 1];
const token = process.env.SAFEOPS_SOCKET_ACCESS_TOKEN;
if (!args.includes('--url') || !/^https?:\/\//.test(url ?? '') || !token) {
  console.error(
    'Set SAFEOPS_SOCKET_ACCESS_TOKEN to a current E1 accessToken, then run pnpm socket:watch --url http://127.0.0.1:<port>',
  );
  process.exitCode = 1;
} else {
  // No client business messages or room selection; observe the same handshake as the frontend.
  const socket = io(url, {
    auth: { token },
    transports: ['websocket'],
    reconnection: false,
    timeout: 10000,
  });
  socket.on('connect', () =>
    console.log(`CONNECTED ${socket.id} (JWT accepted; rooms selected by backend)`),
  );
  socket.on('session.invalidated', (payload) => console.log('SESSION_INVALIDATED', payload.reason));
  socket.on('session.expired', () => console.log('SESSION_EXPIRED TOKEN_EXPIRED'));
  socket.on('disconnect', (reason) => {
    console.log('DISCONNECTED', reason);
    socket.close();
  });
  socket.on('connect_error', (error) => {
    console.error('CONNECT_ERROR', error.message);
    process.exitCode = 1;
    socket.close();
  });
  process.on('SIGINT', () => socket.close());
  process.on('SIGTERM', () => socket.close());
}
