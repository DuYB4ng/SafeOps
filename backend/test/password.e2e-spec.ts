import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { hash, compare } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { io, type Socket } from 'socket.io-client';
import { UserRole, UnitType } from '../src/common/enums';
import { DomainEvents } from '../src/common/events/domain-events';
import { PasswordEmailService } from '../src/modules/auth/password-email.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { PasswordResetToken } from '../src/modules/auth/entities/password-reset-token.entity';
import { RefreshToken } from '../src/modules/auth/entities/refresh-token.entity';
import { tokenHash } from '../src/modules/auth/token.util';
import { toAuthenticatedUser } from '../src/modules/auth/types/authenticated-user';
import { User } from '../src/modules/users/entities/user.entity';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { createE9Harness } from './support/e9-harness';

function data<T>(response: { body: unknown }): T {
  return (response.body as { data: T }).data;
}

describe('Password workflows — isolated PostgreSQL/HTTP/Socket', () => {
  let h: Awaited<ReturnType<typeof createE9Harness>>;
  let passwords: PasswordService;
  let send: jest.SpyInstance;
  let configured: jest.SpyInstance;
  const old = 'Previous-password-123!';
  const next = 'Replacement-password-456!';
  const deliveries: { email: string; token: string }[] = [];
  const sockets: Socket[] = [];

  beforeAll(async () => {
    h = await createE9Harness();
    passwords = h.app.get(PasswordService);
    configured = jest
      .spyOn(h.app.get(PasswordEmailService), 'assertConfigured')
      .mockImplementation(() => undefined);
    send = jest
      .spyOn(h.app.get(PasswordEmailService), 'sendReset')
      .mockImplementation((email, token) => {
        deliveries.push({ email, token });
        return Promise.resolve();
      });
  }, 30000);
  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    jest.restoreAllMocks();
    await h?.close();
  });

  async function account(role = UserRole.REPORTER) {
    const unit =
      role === UserRole.RESPONDER
        ? await h.db
            .getRepository(Unit)
            .save(
              h.db
                .getRepository(Unit)
                .create({ name: 'Password test unit', type: UnitType.SECURITY }),
            )
        : null;
    return h.db.getRepository(User).save(
      h.db.getRepository(User).create({
        email: `password-${randomUUID()}@example.test`,
        fullName: 'Password test',
        passwordHash: await hash(old, 10),
        passwordVersion: 0,
        role,
        unitId: unit?.id ?? null,
        isActive: true,
      }),
    );
  }
  async function pair(user: User) {
    const result = await request(h.url)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: old })
      .expect(200);
    return data<{ accessToken: string; refreshToken: string }>(result);
  }
  async function tokenFor(user: User) {
    await passwords.forgot(user.email);
    const token = deliveries.findLast((d) => d.email === user.email)?.token;
    if (!token) throw new Error('Expected test delivery');
    return token;
  }

  it('migration creates defaults and constraints; down/up preserve the original schema', async () => {
    // Roll back newer migrations before the password migration under test.
    // The latest migration is no longer necessarily PasswordManagement.
    const applied = await h.db.query<{ name: string }[]>(
      'SELECT name FROM migrations ORDER BY id DESC',
    );
    for (const migration of applied) {
      await h.db.undoLastMigration();
      if (migration.name === 'PasswordManagement1797897600000') break;
    }
    expect(
      (
        await h.db.query<[{ name: string | null }]>(
          "SELECT to_regclass('public.password_reset_tokens') AS name",
        )
      )[0].name,
    ).toBeNull();
    const legacyId = randomUUID();
    await h.db.query('INSERT INTO users(id,email,password_hash,full_name) VALUES ($1,$2,$3,$4)', [
      legacyId,
      `legacy-${legacyId}@example.test`,
      await hash(old, 10),
      'Legacy account',
    ]);
    await h.db.runMigrations();
    const [legacy] = await h.db.query<[{ password_version: number; full_name: string }]>(
      'SELECT password_version,full_name FROM users WHERE id=$1',
      [legacyId],
    );
    expect(legacy).toEqual({ password_version: 0, full_name: 'Legacy account' });
    const user = await account();
    const row = await h.db
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.passwordVersion')
      .where('u.id = :id', { id: user.id })
      .getOneOrFail();
    expect(row.passwordVersion).toBe(0);
  });

  it('HTTP changes a password, revokes old access/refresh, closes the Socket and permits new login', async () => {
    const user = await account();
    const tokens = await pair(user);
    const socket = io(h.url, {
      autoConnect: false,
      transports: ['websocket'],
      auth: { token: tokens.accessToken },
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
      socket.connect();
    });
    const invalidation = new Promise<string>((resolve) =>
      socket.once('session.invalidated', (p: { reason: string }) => resolve(p.reason)),
    );
    const disconnected = new Promise<void>((resolve) => socket.once('disconnect', () => resolve()));
    const result = await request(h.url)
      .post('/api/v1/auth/change-password')
      .auth(tokens.accessToken, { type: 'bearer' })
      .send({ currentPassword: old, newPassword: next })
      .expect(200);
    expect(data(result)).toEqual({ changed: true });
    expect(result.headers['cache-control']).toBe('no-store');
    expect(await invalidation).toBe('PASSWORD_CHANGED');
    await disconnected;
    await request(h.url)
      .get('/api/v1/auth/me')
      .auth(tokens.accessToken, { type: 'bearer' })
      .expect(401);
    await request(h.url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: tokens.refreshToken })
      .expect(401);
    await request(h.url)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: old })
      .expect(401);
    await request(h.url)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: next })
      .expect(200);
    const legacy = await h.app.get(JwtService).signAsync({ sub: user.id });
    await request(h.url).get('/api/v1/auth/me').auth(legacy, { type: 'bearer' }).expect(401);
  }, 15000);

  it('rejects wrong current password, unchanged password and roles outside Admin reset', async () => {
    const user = await account();
    await expect(
      passwords.change(toAuthenticatedUser(user), { currentPassword: 'wrong', newPassword: next }),
    ).rejects.toMatchObject({ response: { code: 'CURRENT_PASSWORD_INVALID' } });
    await expect(
      passwords.change(toAuthenticatedUser(user), { currentPassword: old, newPassword: old }),
    ).rejects.toMatchObject({ response: { code: 'PASSWORD_UNCHANGED' } });
    const tokens = await pair(user);
    await request(h.url)
      .post(`/api/v1/users/${user.id}/reset-password`)
      .auth(tokens.accessToken, { type: 'bearer' })
      .send({ currentPassword: old, newPassword: next })
      .expect(403);
  });

  it.each(Object.values(UserRole))(
    'changes passwords for %s without leaking the credential version',
    async (role) => {
      const user = await account(role);
      await passwords.change(toAuthenticatedUser(user), {
        currentPassword: old,
        newPassword: next,
      });
      const result = await request(h.url)
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: next })
        .expect(200);
      const profile = data<{ user: Record<string, unknown> }>(result).user;
      expect(profile).not.toHaveProperty('passwordVersion');
      expect(profile).not.toHaveProperty('passwordHash');
    },
  );

  it('Admin cannot reset a locked/missing target or bypass reauthentication', async () => {
    const admin = await account(UserRole.ADMIN);
    const user = await account();
    await h.db.getRepository(User).update(user.id, { isActive: false });
    await expect(
      passwords.change(
        toAuthenticatedUser(admin),
        { currentPassword: old, newPassword: next },
        user.id,
      ),
    ).rejects.toMatchObject({ response: { code: 'ACCOUNT_INACTIVE' } });
    await expect(
      passwords.change(
        toAuthenticatedUser(admin),
        { currentPassword: old, newPassword: next },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('HTTP requires JWT, rejects coercion/extra fields, validates UTF-8 byte cap and enforces throttle', async () => {
    const user = await account();
    const tokens = await pair(user);
    await request(h.url)
      .post('/api/v1/auth/change-password')
      .send({ currentPassword: old, newPassword: next })
      .expect(401);
    for (const newPassword of [123456789, '短'.repeat(25)]) {
      await request(h.url)
        .post('/api/v1/auth/change-password')
        .auth(tokens.accessToken, { type: 'bearer' })
        .send({ currentPassword: old, newPassword })
        .expect(400);
    }
    await request(h.url)
      .post('/api/v1/auth/change-password')
      .auth(tokens.accessToken, { type: 'bearer' })
      .send({ currentPassword: old, newPassword: next, role: 'ADMIN' })
      .expect(400);
    let limited = false;
    for (let i = 0; i < 6; i++) {
      const result = await request(h.url)
        .post('/api/v1/auth/change-password')
        .auth(tokens.accessToken, { type: 'bearer' })
        .send({ currentPassword: 'wrong', newPassword: next });
      if (result.status === 429) {
        limited = true;
        break;
      }
      expect(result.status).toBe(422);
    }
    expect(limited).toBe(true);
  });

  it('forgot responses are generic; stores only a digest, does not revoke sessions and applies cooldown', async () => {
    const user = await account();
    const tokens = await pair(user);
    const result = await request(h.url)
      .post('/api/v1/auth/forgot-password')
      .send({ email: user.email })
      .expect(202);
    const missing = await request(h.url)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'absent@example.test' })
      .expect(202);
    expect(data(result)).toEqual(data(missing));
    expect(data(result)).toEqual({ accepted: true });
    const token = deliveries.findLast((d) => d.email === user.email)!.token;
    const stored = await h.db
      .getRepository(PasswordResetToken)
      .createQueryBuilder('p')
      .addSelect('p.tokenHash')
      .where('p.userId = :id', { id: user.id })
      .getOneOrFail();
    expect(stored.tokenHash).toBe(tokenHash(token));
    expect(stored.tokenHash).not.toBe(token);
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBe(900000);
    const count = send.mock.calls.length;
    await passwords.forgot(user.email);
    expect(send).toHaveBeenCalledTimes(count);
    await request(h.url)
      .get('/api/v1/auth/me')
      .auth(tokens.accessToken, { type: 'bearer' })
      .expect(200);
  });

  it('reset via HTTP consumes the token exactly once and revokes previous refresh tokens', async () => {
    const user = await account();
    const tokens = await pair(user);
    const token = await tokenFor(user);
    await request(h.url)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: next })
      .expect(200);
    await request(h.url)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: old })
      .expect(422);
    await request(h.url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: tokens.refreshToken })
      .expect(401);
    expect(
      await h.db.getRepository(RefreshToken).countBy({ userId: user.id, isRevoked: false }),
    ).toBe(0);
  });

  it('rejects expired, superseded, disabled and deleted account tokens with the same error', async () => {
    const user = await account();
    const token = await tokenFor(user);
    await h.db
      .getRepository(PasswordResetToken)
      .update(
        { userId: user.id },
        { expiresAt: new Date(Date.now() - 1000), createdAt: new Date(Date.now() - 61000) },
      );
    await expect(passwords.reset({ token, newPassword: next })).rejects.toMatchObject({
      response: { code: 'PASSWORD_RESET_INVALID' },
    });
    const fresh = await tokenFor(user);
    expect(fresh).not.toBe(token);
    await expect(passwords.reset({ token, newPassword: next })).rejects.toMatchObject({
      response: { code: 'PASSWORD_RESET_INVALID' },
    });
    await h.db.getRepository(User).update(user.id, { isActive: false });
    await expect(passwords.reset({ token: fresh, newPassword: next })).rejects.toMatchObject({
      response: { code: 'PASSWORD_RESET_INVALID' },
    });
    const count = send.mock.calls.length;
    await passwords.forgot(user.email);
    expect(send).toHaveBeenCalledTimes(count);
    await h.db.getRepository(User).softDelete(user.id);
    await expect(passwords.reset({ token: fresh, newPassword: next })).rejects.toMatchObject({
      response: { code: 'PASSWORD_RESET_INVALID' },
    });
  });

  it('serializes concurrent reset attempts; exactly one succeeds', async () => {
    const user = await account();
    const token = await tokenFor(user);
    const results = await Promise.allSettled([
      passwords.reset({ token, newPassword: next }),
      passwords.reset({ token, newPassword: 'Other-password-123!' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });

  it('rolls back password/version/tokens if session revocation fails, and emits nothing', async () => {
    const user = await account();
    const token = await tokenFor(user);
    const [{ password_hash: before }] = await h.db.query<[{ password_hash: string }]>(
      'SELECT password_hash FROM users WHERE id=$1',
      [user.id],
    );
    // A real database trigger injects a failure after the password UPDATE.
    await h.db.query(
      `CREATE FUNCTION password_test_failure() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'test failure'; END; $$ LANGUAGE plpgsql`,
    );
    await h.db.query(
      `CREATE TRIGGER password_test_failure BEFORE UPDATE ON password_reset_tokens FOR EACH ROW EXECUTE FUNCTION password_test_failure()`,
    );
    const event = jest.fn();
    h.app.get(EventEmitter2).on(DomainEvents.USER_SESSIONS_INVALIDATED, event);
    try {
      await expect(passwords.reset({ token, newPassword: next })).rejects.toThrow(
        'Password operation failed',
      );
      const [after] = await h.db.query<[{ password_hash: string; password_version: number }]>(
        'SELECT password_hash,password_version FROM users WHERE id=$1',
        [user.id],
      );
      expect(after.password_hash).toBe(before);
      expect(after.password_version).toBe(0);
      expect(event).not.toHaveBeenCalled();
    } finally {
      h.app.get(EventEmitter2).off(DomainEvents.USER_SESSIONS_INVALIDATED, event);
      await h.db.query('DROP TRIGGER password_test_failure ON password_reset_tokens');
      await h.db.query('DROP FUNCTION password_test_failure()');
    }
    await passwords.reset({ token, newPassword: next });
  });

  it('Admin reauthenticates, resets only the target and invalidates the target recovery link', async () => {
    const admin = await account(UserRole.ADMIN);
    const user = await account();
    const adminPair = await pair(admin);
    const targetPair = await pair(user);
    const token = await tokenFor(user);
    await request(h.url)
      .post(`/api/v1/users/${user.id}/reset-password`)
      .auth(adminPair.accessToken, { type: 'bearer' })
      .send({ currentPassword: 'wrong', newPassword: next })
      .expect(422);
    await request(h.url)
      .post(`/api/v1/users/${user.id}/reset-password`)
      .auth(adminPair.accessToken, { type: 'bearer' })
      .send({ currentPassword: old, newPassword: next })
      .expect(200);
    await request(h.url)
      .get('/api/v1/auth/me')
      .auth(targetPair.accessToken, { type: 'bearer' })
      .expect(401);
    await request(h.url)
      .get('/api/v1/auth/me')
      .auth(adminPair.accessToken, { type: 'bearer' })
      .expect(200);
    await expect(passwords.reset({ token, newPassword: old })).rejects.toMatchObject({
      response: { code: 'PASSWORD_RESET_INVALID' },
    });
    const [row] = await h.db.query<[{ password_hash: string }]>(
      'SELECT password_hash FROM users WHERE id=$1',
      [user.id],
    );
    expect(await compare(next, row.password_hash)).toBe(true);
  });

  it('unconfigured SMTP fails uniformly without looking up an account; failed delivery does not expose secrets', async () => {
    configured.mockRestore();
    const result = await request(h.url)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'absent@example.test' })
      .expect(503);
    const error = result.body as { code?: string; error?: string };
    expect(error.code ?? error.error).toBe('PASSWORD_EMAIL_UNAVAILABLE');
    configured = jest
      .spyOn(h.app.get(PasswordEmailService), 'assertConfigured')
      .mockImplementation(() => undefined);
    send.mockRejectedValueOnce(new Error('secret SMTP diagnostic'));
    const user = await account();
    expect(await passwords.forgot(user.email)).toEqual({ accepted: true });
  });
});
