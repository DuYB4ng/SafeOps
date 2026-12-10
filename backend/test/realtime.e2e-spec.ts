import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import { UserRole, UnitType } from '../src/common/enums';
import { SessionServerEvents } from '../src/modules/realtime/events/session-events';
import { RealtimeGateway } from '../src/modules/realtime/realtime.gateway';
import { Rooms } from '../src/modules/realtime/rooms';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { User } from '../src/modules/users/entities/user.entity';
import { UsersService } from '../src/modules/users/users.service';

type TestSocket = Socket<SessionServerEvents, Record<string, never>>;
interface Pair {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string };
}

describe('S7.1 / E2 real Socket.IO + HTTP + PostgreSQL', () => {
  let app: INestApplication;
  let db: DataSource;
  let gateway: RealtimeGateway;
  let url: string;
  let unitId: string;
  let nextUnitId: string;
  let admin: Pair;
  const clients = new Set<TestSocket>();
  const password = 'Socket-E2-test-123!';

  async function account(role: UserRole): Promise<Pair> {
    const users = db.getRepository(User);
    const email = `socket-${randomUUID()}@example.test`;
    await users.save(
      users.create({
        email,
        fullName: 'Socket test',
        passwordHash: await hash(password, 10),
        role,
        isActive: true,
        unitId: role === UserRole.RESPONDER ? unitId : null,
      }),
    );
    const response = await request(url)
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return (response.body as { data: Pair }).data;
  }

  function socket(
    token?: unknown,
    transport: 'websocket' | 'polling' = 'websocket',
    origin?: string,
  ): TestSocket {
    const client: TestSocket = io(url, {
      autoConnect: false,
      reconnection: false,
      forceNew: true,
      transports: [transport],
      auth: { token },
      ...(origin ? { extraHeaders: { Origin: origin } } : {}),
    });
    clients.add(client);
    return client;
  }

  function connected(client: TestSocket): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket connection timeout')), 5000);
      client.once('connect', () => {
        clearTimeout(timer);
        resolve();
      });
      client.once('connect_error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      client.connect();
    });
  }

  function rejected(client: TestSocket): Promise<Error> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Expected handshake rejection')), 5000);
      client.once('connect_error', (error) => {
        clearTimeout(timer);
        resolve(error);
      });
      client.once('connect', () => {
        clearTimeout(timer);
        reject(new Error('Unexpected authorized connection'));
      });
      client.connect();
    });
  }

  function disconnected(client: TestSocket): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Expected server disconnect')), 6000);
      client.once('disconnect', (reason) => {
        clearTimeout(timer);
        resolve(reason);
      });
    });
  }

  const adminPatch = (id: string, action: string, body: object) =>
    request(url)
      .patch(`/api/v1/users/${id}/${action}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send(body);

  beforeAll(async () => {
    if (process.env.SAFEOPS_E1_TEST_ISOLATED !== '1')
      throw new Error('Configure a dedicated E2E database first; see backend/README.md');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    db = app.get(DataSource);
    gateway = app.get(RealtimeGateway);
    url = await app.getUrl();
    const units = db.getRepository(Unit);
    unitId = (
      await units.save(units.create({ name: `socket-${randomUUID()}`, type: UnitType.SECURITY }))
    ).id;
    nextUnitId = (
      await units.save(units.create({ name: `socket-${randomUUID()}`, type: UnitType.MEDICAL }))
    ).id;
    admin = await account(UserRole.ADMIN);
  }, 30000);

  afterEach(() => {
    for (const client of clients) {
      client.removeAllListeners();
      client.disconnect();
    }
    clients.clear();
    jest.restoreAllMocks();
  });
  afterAll(async () => {
    if (app) await app.close();
  });

  it('joins only server-selected user/role/unit rooms for all five E1 roles', async () => {
    for (const role of Object.values(UserRole)) {
      const pair = role === UserRole.ADMIN ? admin : await account(role);
      const client = socket(pair.accessToken);
      client.auth = {
        token: pair.accessToken,
        role: 'ADMIN',
        unitId: nextUnitId,
        rooms: ['role:ADMIN'],
      };
      await connected(client);
      const serverSocket = gateway.server.sockets.sockets.get(client.id!);
      expect(serverSocket).toBeDefined();
      expect([...serverSocket!.rooms].sort()).toEqual(
        [
          client.id!,
          Rooms.user(pair.user.id),
          Rooms.role(role),
          ...(role === UserRole.RESPONDER ? [Rooms.unit(unitId)] : []),
        ].sort(),
      );
    }
  });

  it('rejects missing/invalid/refresh/expired/wrong-algorithm tokens at handshake', async () => {
    const jwt = app.get(JwtService);
    const secret = app.get(ConfigService).getOrThrow<string>('jwt.accessSecret');
    const expired = await jwt.signAsync(
      { sub: admin.user.id },
      { secret, algorithm: 'HS256', expiresIn: -1 },
    );
    const wrongAlgorithm = await jwt.signAsync(
      { sub: admin.user.id },
      { secret, algorithm: 'HS384', expiresIn: 30 },
    );
    const invalidSub = await jwt.signAsync(
      { sub: 'not-a-uuid' },
      { secret, algorithm: 'HS256', expiresIn: 30 },
    );
    for (const token of [
      undefined,
      123,
      'invalid',
      admin.refreshToken,
      expired,
      wrongAlgorithm,
      invalidSub,
    ]) {
      expect((await rejected(socket(token))).message).toBe('UNAUTHORIZED');
    }
  });

  it('enforces Origin for both transports and supplies polling CORS headers', async () => {
    for (const transport of ['websocket', 'polling'] as const) {
      await rejected(socket(admin.accessToken, transport, 'https://foreign.example.test'));
      await connected(socket(admin.accessToken, transport, 'http://localhost:3000'));
    }
    const response = await request(url)
      .get('/socket.io/?EIO=4&transport=polling')
      .set('Origin', 'http://localhost:3000')
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    await request(url)
      .get('/socket.io/?EIO=4&transport=polling')
      .set('Origin', 'https://foreign.example.test')
      .expect(403);
  });

  it('locks by uppercase UUID, disconnects all devices, leaves another user connected and rejects a new handshake', async () => {
    const user = await account(UserRole.OPERATOR);
    const first = socket(user.accessToken);
    const second = socket(user.accessToken);
    const other = socket(admin.accessToken);
    await Promise.all([connected(first), connected(second), connected(other)]);
    const reasons: string[] = [];
    first.on('session.invalidated', (payload) => reasons.push(payload.reason));
    second.on('session.invalidated', (payload) => reasons.push(payload.reason));
    const closed = Promise.all([disconnected(first), disconnected(second)]);
    await adminPatch(user.user.id.toUpperCase(), 'status', { isActive: false }).expect(200);
    expect(await closed).toEqual(['io server disconnect', 'io server disconnect']);
    expect(reasons).toEqual(['ACCOUNT_LOCKED', 'ACCOUNT_LOCKED']);
    expect(other.connected).toBe(true);
    expect((await rejected(socket(user.accessToken))).message).toBe('UNAUTHORIZED');
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: user.refreshToken })
      .expect(401);
  });

  it('role change by uppercase UUID disconnects the socket and reconnect uses the current database role/unit', async () => {
    const user = await account(UserRole.OPERATOR);
    const client = socket(user.accessToken);
    await connected(client);
    let reason: string | undefined;
    client.on('session.invalidated', (payload) => {
      reason = payload.reason;
    });
    const closed = disconnected(client);
    await adminPatch(user.user.id.toUpperCase(), 'role', { role: 'RESPONDER', unitId }).expect(200);
    await closed;
    expect(reason).toBe('ROLE_CHANGED');
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: user.refreshToken })
      .expect(401);
    // E1 deliberately reloads scope from DB even for an older, still-valid access JWT.
    const next = socket(user.accessToken);
    await connected(next);
    expect([...gateway.server.sockets.sockets.get(next.id!)!.rooms]).toEqual(
      expect.arrayContaining([Rooms.role(UserRole.RESPONDER), Rooms.unit(unitId)]),
    );
    expect(
      gateway.server.sockets.sockets.get(next.id!)!.rooms.has(Rooms.role(UserRole.OPERATOR)),
    ).toBe(false);
  });

  it('unit reassignment disconnects RESPONDER and never retains the old unit room', async () => {
    const user = await account(UserRole.RESPONDER);
    const client = socket(user.accessToken);
    await connected(client);
    let reason: string | undefined;
    client.on('session.invalidated', (payload) => {
      reason = payload.reason;
    });
    const closed = disconnected(client);
    await request(url)
      .patch(`/api/v1/users/${user.user.id.toUpperCase()}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ unitId: nextUnitId.toUpperCase() })
      .expect(200);
    await closed;
    expect(reason).toBe('UNIT_CHANGED');
    const next = socket(user.accessToken);
    await connected(next);
    const rooms = gateway.server.sockets.sockets.get(next.id!)!.rooms;
    expect(rooms.has(Rooms.unit(nextUnitId))).toBe(true);
    expect(rooms.has(Rooms.unit(unitId))).toBe(false);
  });

  it('disconnects at JWT expiry, then accepts a new token from the existing E1 refresh endpoint', async () => {
    const user = await account(UserRole.OPERATOR);
    const jwt = app.get(JwtService);
    const token = await jwt.signAsync({ sub: user.user.id }, { expiresIn: 2 });
    const client = socket(token);
    await connected(client);
    let expired = false;
    client.on('session.expired', (payload) => {
      expired = payload.reason === 'TOKEN_EXPIRED';
    });
    expect(await disconnected(client)).toBe('io server disconnect');
    expect(expired).toBe(true);
    expect((await rejected(socket(token))).message).toBe('UNAUTHORIZED');
    const refreshed = await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: user.refreshToken })
      .expect(200);
    await connected(socket((refreshed.body as { data: { accessToken: string } }).data.accessToken));
  });

  it('rejects soft-deleted users at handshake and does not disconnect anyone on a rejected self-lock', async () => {
    const user = await account(UserRole.REPORTER);
    await db.getRepository(User).softDelete(user.user.id);
    expect((await rejected(socket(user.accessToken))).message).toBe('UNAUTHORIZED');
    const client = socket(admin.accessToken);
    await connected(client);
    for (const id of [admin.user.id, admin.user.id.toUpperCase()])
      await adminPatch(id, 'status', { isActive: false }).expect(422);
    expect(client.connected).toBe(true);
  });

  it('does not disconnect or emit a control event if the E2 transaction rolls back', async () => {
    const user = await account(UserRole.OPERATOR);
    const client = socket(user.accessToken);
    await connected(client);
    const control: unknown[] = [];
    client.on('session.invalidated', (payload) => control.push(payload));
    await db.query(
      `CREATE FUNCTION socket_fail_revoke() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id = '${user.user.id}'::uuid THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END $$`,
    );
    await db.query(
      'CREATE TRIGGER socket_fail_revoke BEFORE UPDATE ON refresh_tokens FOR EACH ROW EXECUTE FUNCTION socket_fail_revoke()',
    );
    try {
      await adminPatch(user.user.id, 'status', { isActive: false }).expect(500);
      expect(client.connected).toBe(true);
      expect(control).toEqual([]);
      expect((await db.getRepository(User).findOneByOrFail({ id: user.user.id })).isActive).toBe(
        true,
      );
    } finally {
      await db.query('DROP TRIGGER socket_fail_revoke ON refresh_tokens');
      await db.query('DROP FUNCTION socket_fail_revoke()');
    }
  });

  it('invalidates an in-flight handshake when E2 changes scope during its database read', async () => {
    const user = await account(UserRole.OPERATOR);
    const users = app.get(UsersService);
    const original = users.findCurrentById.bind(users);
    let release!: () => void;
    let entered!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pending = new Promise<void>((resolve) => {
      entered = resolve;
    });
    jest.spyOn(users, 'findCurrentById').mockImplementation(async (id, manager, lock) => {
      const result = await original(id, manager, lock);
      if (id === user.user.id && !manager) {
        entered();
        await gate;
      }
      return result;
    });
    const client = socket(user.accessToken);
    const failed = rejected(client);
    try {
      await pending;
      await adminPatch(user.user.id, 'role', { role: 'COMMANDER' }).expect(200);
    } finally {
      release();
    }
    expect((await failed).message).toBe('UNAUTHORIZED');
  });
});
