import { OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import { Server, Socket } from 'socket.io';
import { UserRole } from '../../common/enums';
import { UserSessionsInvalidatedEvent } from '../../common/events/domain-events';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { SESSION_EVENTS, SessionServerEvents } from './events/session-events';
import { IncidentServerEvents } from './events/incident-socket-events';
import { Rooms } from './rooms';

interface SocketIdentity {
  userId: string;
  role: UserRole;
  unitId: string | null;
  expiresAt: number;
  invalidated: boolean;
}
type ClientEvents = Record<string, never>;
type InterServerEvents = Record<string, never>;
export type SafeOpsSocket = Socket<
  ClientEvents,
  SessionServerEvents & IncidentServerEvents,
  InterServerEvents,
  SocketIdentity
>;
export type SafeOpsSocketServer = Server<
  ClientEvents,
  SessionServerEvents & IncidentServerEvents,
  InterServerEvents,
  SocketIdentity
>;

@WebSocketGateway({ path: '/socket.io', transports: ['websocket', 'polling'] })
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnApplicationShutdown
{
  @WebSocketServer()
  server!: SafeOpsSocketServer;

  private readonly connections = new Map<string, Set<SafeOpsSocket>>();
  private readonly expiryTimers = new Map<SafeOpsSocket, NodeJS.Timeout>();

  constructor(
    private readonly jwt: JwtService,
    private readonly strategy: JwtStrategy,
    private readonly config: ConfigService,
  ) {}

  afterInit(server: SafeOpsSocketServer): void {
    server.use((socket, next) => {
      void this.authenticate(socket)
        .then(() => next())
        .catch(() => {
          this.release(socket);
          const error = Object.assign(new Error('UNAUTHORIZED'), {
            data: { code: 'UNAUTHORIZED' },
          });
          next(error);
        });
    });
  }

  private async authenticate(socket: SafeOpsSocket): Promise<void> {
    const token: unknown = socket.handshake.auth.token;
    if (typeof token !== 'string' || !token || token.length > 8192) throw new Error('UNAUTHORIZED');
    const claims = await this.jwt.verifyAsync<{ sub: unknown; exp: unknown }>(token, {
      secret: this.config.getOrThrow<string>('jwt.accessSecret'),
      algorithms: ['HS256'],
    });
    if (
      typeof claims.sub !== 'string' ||
      !isUUID(claims.sub) ||
      typeof claims.exp !== 'number' ||
      !Number.isSafeInteger(claims.exp)
    )
      throw new Error('UNAUTHORIZED');
    socket.data.userId = claims.sub;
    socket.data.expiresAt = claims.exp * 1000;
    socket.data.invalidated = false;
    // Register before the asynchronous DB read so E2 can also invalidate in-flight handshakes.
    const sockets = this.connections.get(claims.sub) ?? new Set<SafeOpsSocket>();
    sockets.add(socket);
    this.connections.set(claims.sub, sockets);
    socket.conn.once('close', () => this.release(socket));
    const user = await this.strategy.validate(claims);
    if (
      socket.data.invalidated ||
      socket.conn.readyState !== 'open' ||
      socket.data.expiresAt <= Date.now()
    )
      throw new Error('UNAUTHORIZED');
    socket.data.role = user.role;
    socket.data.unitId = user.unitId;
  }

  handleConnection(socket: SafeOpsSocket): void {
    if (socket.data.invalidated || socket.data.expiresAt <= Date.now()) {
      socket.disconnect(true);
      return;
    }
    // Default single-instance adapter joins synchronously; never accept a client room selector.
    void socket.join([
      Rooms.user(socket.data.userId),
      Rooms.role(socket.data.role),
      ...(socket.data.role === UserRole.RESPONDER && socket.data.unitId
        ? [Rooms.unit(socket.data.unitId)]
        : []),
    ]);
    this.scheduleExpiry(socket);
  }

  invalidateSessions(event: UserSessionsInvalidatedEvent): void {
    for (const socket of this.connections.get(event.userId) ?? []) {
      socket.data.invalidated = true;
      if (socket.connected) socket.emit(SESSION_EVENTS.INVALIDATED, { reason: event.reason });
    }
    // E2 has committed before this listener runs. Disconnect every tab/device in the user's room.
    this.server.in(Rooms.user(event.userId)).disconnectSockets(true);
  }

  private scheduleExpiry(socket: SafeOpsSocket): void {
    const remaining = socket.data.expiresAt - Date.now();
    const timer = setTimeout(
      () => {
        if (socket.data.expiresAt > Date.now()) {
          this.scheduleExpiry(socket);
          return;
        }
        socket.emit(SESSION_EVENTS.EXPIRED, { reason: 'TOKEN_EXPIRED' });
        socket.disconnect(true);
      },
      Math.max(0, Math.min(remaining, 2147483647)),
    );
    timer.unref();
    this.expiryTimers.set(socket, timer);
  }

  handleDisconnect(socket: SafeOpsSocket): void {
    this.release(socket);
  }

  private release(socket: SafeOpsSocket): void {
    const timer = this.expiryTimers.get(socket);
    if (timer) clearTimeout(timer);
    this.expiryTimers.delete(socket);
    const sockets = this.connections.get(socket.data.userId);
    sockets?.delete(socket);
    if (sockets?.size === 0) this.connections.delete(socket.data.userId);
  }

  onApplicationShutdown(): void {
    for (const timer of this.expiryTimers.values()) clearTimeout(timer);
    this.expiryTimers.clear();
    this.connections.clear();
  }
}
