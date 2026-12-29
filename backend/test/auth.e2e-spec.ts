import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { compare, hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import { Public } from '../src/common/decorators/public.decorator';
import { Roles } from '../src/common/decorators/roles.decorator';
import { ApiKeyGuard } from '../src/common/guards/api-key.guard';
import { UserRole, UnitType } from '../src/common/enums';
import { User } from '../src/modules/users/entities/user.entity';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { RefreshToken } from '../src/modules/auth/entities/refresh-token.entity';
import { tokenHash } from '../src/modules/auth/token.util';

@Controller('__e1-test')
class BoundaryController {
  @Get('role')
  @Roles(UserRole.COMMANDER)
  role() {
    return { allowed: true };
  }
  @Get('key')
  @Public()
  @UseGuards(ApiKeyGuard)
  key() {
    return { allowed: true };
  }
  @Get('throttle')
  @Public()
  @Throttle({ default: { limit: 2, ttl: 60000 } })
  throttle() {
    return { allowed: true };
  }
}

interface Pair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: { id: string; email: string; role: UserRole; unitId: string | null };
}

describe('E1 Auth HTTP + PostgreSQL', () => {
  let app: INestApplication;
  let db: DataSource;
  let url: string;
  const ids: string[] = [];
  const suffix = randomUUID();
  const password = 'E1-test-password-123!';
  let reporter: Pair;
  let unitId: string;
  const accounts = new Map<UserRole, { email: string; id: string }>();

  async function login(email: string): Promise<Pair> {
    const response = await request(url)
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return (response.body as { data: Pair }).data;
  }

  beforeAll(async () => {
    if (process.env.SAFEOPS_E1_TEST_ISOLATED !== '1') {
      throw new Error('Configure a dedicated E2E database first; see backend/README.md');
    }
    const module = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [BoundaryController],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    db = app.get(DataSource);
    const unit = await db
      .getRepository(Unit)
      .save(db.getRepository(Unit).create({ name: `E1-${suffix}`, type: UnitType.SECURITY }));
    unitId = unit.id;
    const passwordHash = await hash(password, 10);
    for (const role of Object.values(UserRole)) {
      const email = `e1-${role.toLowerCase()}-${suffix}@example.test`;
      const user = await db.getRepository(User).save(
        db.getRepository(User).create({
          email,
          passwordHash,
          fullName: `E1 ${role}`,
          role,
          isActive: true,
          unitId: role === UserRole.RESPONDER ? unitId : null,
        }),
      );
      ids.push(user.id);
      accounts.set(role, { email, id: user.id });
    }
    reporter = await login(accounts.get(UserRole.REPORTER)!.email);
  }, 30000);

  afterAll(async () => {
    // The runner removes only its own disposable PostgreSQL container; no dev cleanup.
    if (app) await app.close();
  });

  it('registers a canonical REPORTER profile with bcrypt and a safe envelope', async () => {
    const email = `register-${suffix}@example.test`;
    const response = await request(url)
      .post('/api/v1/auth/register')
      .send({
        email: `  ${email.toUpperCase()}  `,
        password,
        fullName: '  New Reporter  ',
        phone: '0901234567',
      })
      .expect(201);
    const body = response.body as {
      success: boolean;
      data: Pair['user'];
      requestId: string;
      timestamp: string;
    };
    expect(body).toMatchObject({ success: true, data: { email, role: 'REPORTER', unitId: null } });
    expect(body.requestId).toBe(response.headers['x-request-id']);
    expect(body.timestamp).toBeDefined();
    expect(response.text).not.toContain('passwordHash');
    expect(response.text).not.toContain(password);
    const user = await db
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: body.data.id })
      .getOneOrFail();
    ids.push(user.id);
    expect(await compare(password, user.passwordHash)).toBe(true);
    expect(user.passwordHash).toMatch(/^\$2[ab]\$10\$/);
    await request(url)
      .post('/api/v1/auth/register')
      .send({ email: email.toUpperCase(), password, fullName: 'duplicate' })
      .expect(409)
      .expect(({ body }: { body: { error: string } }) =>
        expect(body.error).toBe('EMAIL_ALREADY_EXISTS'),
      );
  });

  it('rejects privilege injection and invalid DTO types/lengths without implicit string coercion', async () => {
    const valid = { email: `bad-${suffix}@example.test`, password, fullName: 'Reporter' };
    for (const field of ['role', 'unitId', 'isActive', 'passwordHash', 'id']) {
      await request(url)
        .post('/api/v1/auth/register')
        .send({ ...valid, [field]: 'ADMIN' })
        .expect(400);
    }
    for (const change of [
      { email: 'invalid' },
      { password: 'short' },
      { password: 123456789 },
      { fullName: '   ' },
      { fullName: 123 },
      { password: 'é'.repeat(37) },
      { phone: 12345 },
      { phone: '012345678' },
      { phone: '01234567890' },
      { phone: '01234abc89' },
    ]) {
      await request(url)
        .post('/api/v1/auth/register')
        .send({ ...valid, ...change })
        .expect(400);
    }
    await request(url).post('/api/v1/auth/refresh').send({ refreshToken: 123 }).expect(400);
  });

  it('handles two concurrent register requests with one 201 and one precise 409', async () => {
    const email = `race-${suffix}@example.test`;
    const responses = await Promise.all(
      [0, 1].map(() =>
        request(url).post('/api/v1/auth/register').send({ email, password, fullName: 'Race' }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    const conflict = responses.find((r) => r.status === 409)!;
    expect((conflict.body as { error: string }).error).toBe('EMAIL_ALREADY_EXISTS');
  });

  it.each(Object.values(UserRole))(
    'logs in %s with current me, TTL and minimal access claims',
    async (role) => {
      const pair = await login(accounts.get(role)!.email);
      expect(pair.user).toMatchObject({
        role,
        unitId: role === UserRole.RESPONDER ? unitId : null,
      });
      expect(pair.refreshToken).toMatch(/^[a-f0-9]{64}$/);
      expect(pair.expiresIn).toBe(900);
      const claims = app.get(JwtService).decode<Record<string, unknown>>(pair.accessToken);
      expect(Number(claims.exp) - Number(claims.iat)).toBe(900);
      expect(Object.keys(claims).sort()).toEqual(['exp', 'iat', 'pv', 'role', 'sub', 'unitId']);
      expect(claims.pv).toBe(0);
      const me = await request(url)
        .get('/api/v1/auth/me')
        .auth(pair.accessToken, { type: 'bearer' })
        .expect(200);
      expect(me.text).not.toContain('passwordHash');
      expect(me.body).toMatchObject({ data: { id: accounts.get(role)!.id, role } });
      const token = await db
        .getRepository(RefreshToken)
        .createQueryBuilder('t')
        .addSelect('t.tokenHash')
        .where('t.tokenHash = :hash', { hash: tokenHash(pair.refreshToken) })
        .getOneOrFail();
      expect(token.tokenHash).not.toBe(pair.refreshToken);
      expect(token.expiresAt.getTime() - Date.now()).toBeGreaterThan(604790000);
    },
  );

  it('uses one safe failure for wrong email/password, locked and deleted accounts', async () => {
    const account = accounts.get(UserRole.OPERATOR)!;
    const wrong = await request(url)
      .post('/api/v1/auth/login')
      .send({ email: account.email, password: 'wrong-password' })
      .expect(401);
    const absent = await request(url)
      .post('/api/v1/auth/login')
      .send({ email: `missing-${suffix}@example.test`, password })
      .expect(401);
    await db.getRepository(User).update(account.id, { isActive: false });
    const locked = await request(url)
      .post('/api/v1/auth/login')
      .send({ email: account.email, password })
      .expect(401);
    await db.getRepository(User).update(account.id, { isActive: true, deletedAt: new Date() });
    const deleted = await request(url)
      .post('/api/v1/auth/login')
      .send({ email: account.email, password })
      .expect(401);
    for (const response of [absent, locked, deleted])
      expect(response.body).toMatchObject({
        error: 'UNAUTHORIZED',
        message: (wrong.body as { message: string }).message,
      });
    await db.getRepository(User).update(account.id, { deletedAt: null });
  });

  it('rejects missing, expired, malformed and refresh Bearer tokens; reflects role/status DB changes', async () => {
    const jwt = app.get(JwtService);
    const expired = jwt.sign({ sub: reporter.user.id }, { expiresIn: -1 });
    const noExpiry = new JwtService({
      secret: app.get(ConfigService).getOrThrow<string>('jwt.accessSecret'),
    }).sign({ sub: reporter.user.id });
    const invalidSubject = jwt.sign({ sub: 'not-a-uuid' });
    const wrongAlgorithm = jwt.sign({ sub: reporter.user.id }, { algorithm: 'HS384' });
    for (const token of [
      '',
      'invalid',
      expired,
      noExpiry,
      invalidSubject,
      wrongAlgorithm,
      reporter.refreshToken,
    ]) {
      const call = request(url).get('/api/v1/auth/me');
      if (token) call.auth(token, { type: 'bearer' });
      await call.expect(401);
    }
    await request(url)
      .get('/api/v1/__e1-test/role')
      .auth(reporter.accessToken, { type: 'bearer' })
      .expect(403);
    await db.getRepository(User).update(reporter.user.id, { role: UserRole.COMMANDER });
    await request(url)
      .get('/api/v1/__e1-test/role')
      .auth(reporter.accessToken, { type: 'bearer' })
      .expect(200);
    await db.getRepository(User).update(reporter.user.id, { isActive: false });
    await request(url)
      .get('/api/v1/auth/me')
      .auth(reporter.accessToken, { type: 'bearer' })
      .expect(401);
    await db
      .getRepository(User)
      .update(reporter.user.id, { isActive: true, role: UserRole.REPORTER });
  });

  it('rotates atomically: concurrent use succeeds once and replay/expired/locked/deleted tokens fail', async () => {
    const pair = await login(accounts.get(UserRole.REPORTER)!.email);
    const responses = await Promise.all(
      [0, 1].map(() =>
        request(url).post('/api/v1/auth/refresh').send({ refreshToken: pair.refreshToken }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([200, 401]);
    const next = (responses.find((r) => r.status === 200)!.body as { data: Pair }).data;
    expect(next.refreshToken).not.toBe(pair.refreshToken);
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(401);
    await db
      .getRepository(RefreshToken)
      .update({ tokenHash: tokenHash(next.refreshToken) }, { expiresAt: new Date(0) });
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: next.refreshToken })
      .expect(401);
    await request(url).post('/api/v1/auth/refresh').send({ refreshToken: 'unknown' }).expect(401);
    const another = await login(accounts.get(UserRole.REPORTER)!.email);
    await db.getRepository(User).update(reporter.user.id, { isActive: false });
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: another.refreshToken })
      .expect(401);
    await db
      .getRepository(User)
      .update(reporter.user.id, { isActive: true, deletedAt: new Date() });
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: another.refreshToken })
      .expect(401);
    await db.getRepository(User).update(reporter.user.id, { deletedAt: null });
  });

  it('rolls back revocation if PostgreSQL refuses insertion of the replacement token', async () => {
    const pair = await login(accounts.get(UserRole.REPORTER)!.email);
    // Test DB only: fail the actual INSERT, not a mocked transaction.
    await db.query(
      `CREATE FUNCTION e1_fail_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'private-test-error'; END $$`,
    );
    await db.query(
      `CREATE TRIGGER e1_fail_insert BEFORE INSERT ON refresh_tokens FOR EACH ROW EXECUTE FUNCTION e1_fail_insert()`,
    );
    try {
      const response = await request(url)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: pair.refreshToken })
        .expect(500);
      expect(response.text).not.toContain('private-test-error');
      expect(response.text).not.toContain(pair.refreshToken);
      const record = await db
        .getRepository(RefreshToken)
        .findOneByOrFail({ tokenHash: tokenHash(pair.refreshToken) });
      expect(record.isRevoked).toBe(false);
    } finally {
      await db.query('DROP TRIGGER e1_fail_insert ON refresh_tokens');
      await db.query('DROP FUNCTION e1_fail_insert()');
    }
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(200);
  });

  it('logs out only the owned session; repeat/expired own token are idempotent', async () => {
    const first = await login(accounts.get(UserRole.REPORTER)!.email);
    const second = await login(accounts.get(UserRole.REPORTER)!.email);
    const other = await login(accounts.get(UserRole.ADMIN)!.email);
    await request(url)
      .post('/api/v1/auth/logout')
      .auth(first.accessToken, { type: 'bearer' })
      .send({ refreshToken: other.refreshToken })
      .expect(403);
    await request(url)
      .post('/api/v1/auth/logout')
      .auth(first.accessToken, { type: 'bearer' })
      .send({})
      .expect(400);
    await request(url)
      .post('/api/v1/auth/logout')
      .auth(first.accessToken, { type: 'bearer' })
      .send({ refreshToken: 'unknown' })
      .expect(401);
    await request(url)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: first.refreshToken })
      .expect(401);
    for (let i = 0; i < 2; i++)
      await request(url)
        .post('/api/v1/auth/logout')
        .auth(first.accessToken, { type: 'bearer' })
        .send({ refreshToken: first.refreshToken })
        .expect(200);
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(401);
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: second.refreshToken })
      .expect(200);
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: other.refreshToken })
      .expect(200);
    await request(url)
      .get('/api/v1/auth/me')
      .auth(first.accessToken, { type: 'bearer' })
      .expect(200); // documented access TTL limitation
  });

  it('accepts logout of an expired owned refresh token and reads legacy email casing safely', async () => {
    const account = accounts.get(UserRole.OPERATOR)!;
    await db.getRepository(User).update(account.id, { email: account.email.toUpperCase() });
    const pair = await login(account.email);
    await db
      .getRepository(RefreshToken)
      .update({ tokenHash: tokenHash(pair.refreshToken) }, { expiresAt: new Date(0) });
    await request(url)
      .post('/api/v1/auth/logout')
      .auth(pair.accessToken, { type: 'bearer' })
      .send({ refreshToken: pair.refreshToken })
      .expect(200);
    await request(url)
      .post('/api/v1/auth/register')
      .send({ email: account.email, password, fullName: 'Duplicate legacy' })
      .expect(409);
    await db.getRepository(User).update(account.id, { email: account.email });
  });

  it('runs the full register -> login -> me -> refresh -> logout -> rejected refresh HTTP chain', async () => {
    const email = `golden-${suffix}@example.test`;
    await request(url)
      .post('/api/v1/auth/register')
      .send({ email, password, fullName: 'E1 Golden' })
      .expect(201);
    const pair = await login(email);
    await request(url)
      .get('/api/v1/auth/me')
      .auth(pair.accessToken, { type: 'bearer' })
      .expect(200);
    const response = await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(200);
    const next = (response.body as { data: Pair }).data;
    await request(url)
      .post('/api/v1/auth/logout')
      .auth(next.accessToken, { type: 'bearer' })
      .send({ refreshToken: next.refreshToken })
      .expect(200);
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: next.refreshToken })
      .expect(401);
    console.info(
      'E1 live HTTP chain: register 201 -> login 200 -> me 200 -> refresh 200 -> logout 200 -> refresh 401',
    );
  });

  it('updates only own contact fields, persists them, clears phone and keeps the session valid', async () => {
    const pair = await login(accounts.get(UserRole.REPORTER)!.email);
    const before = await db.getRepository(User).findOneByOrFail({ id: pair.user.id });
    const response = await request(url)
      .patch('/api/v1/auth/me')
      .auth(pair.accessToken, { type: 'bearer' })
      .send({ fullName: '  Reporter Updated  ', phone: ' 0912345678 ' })
      .expect(200);
    expect((response.body as { data: unknown }).data).toEqual({
      id: before.id,
      email: before.email,
      fullName: 'Reporter Updated',
      phone: '0912345678',
      role: UserRole.REPORTER,
      unitId: null,
      isActive: true,
    });
    expect(response.headers['cache-control']).toBe('no-store');
    const after = await db.getRepository(User).findOneByOrFail({ id: pair.user.id });
    expect(after.fullName).toBe('Reporter Updated');
    expect(after.email).toBe(before.email);
    await request(url)
      .patch('/api/v1/auth/me')
      .auth(pair.accessToken, { type: 'bearer' })
      .send({ phone: null })
      .expect(200);
    const me = await request(url)
      .get('/api/v1/auth/me')
      .auth(pair.accessToken, { type: 'bearer' })
      .expect(200);
    expect((me.body as { data: { phone: string | null } }).data.phone).toBeNull();
    expect((me.body as { data: { fullName: string } }).data.fullName).toBe('Reporter Updated');
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(200);
    const other = await db
      .getRepository(User)
      .findOneByOrFail({ id: accounts.get(UserRole.ADMIN)!.id });
    expect(other.fullName).toBe('E1 ADMIN');
  });

  it('rejects unauthenticated, non-Reporter, protected fields and invalid profile input without mutations', async () => {
    await request(url).patch('/api/v1/auth/me').send({ fullName: 'Unauthorized' }).expect(401);
    for (const role of [
      UserRole.ADMIN,
      UserRole.COMMANDER,
      UserRole.OPERATOR,
      UserRole.RESPONDER,
    ]) {
      const pair = await login(accounts.get(role)!.email);
      await request(url)
        .patch('/api/v1/auth/me')
        .auth(pair.accessToken, { type: 'bearer' })
        .send({ fullName: 'Forbidden' })
        .expect(403);
    }
    const pair = await login(accounts.get(UserRole.REPORTER)!.email);
    const before = await db.getRepository(User).findOneByOrFail({ id: pair.user.id });
    for (const body of [
      {},
      { fullName: ' ' },
      { fullName: null },
      { fullName: 123 },
      { fullName: 'x'.repeat(256) },
      { phone: 123 },
      { phone: '' },
      { phone: 'invalid' },
      { phone: '012345678' },
      { phone: '01234567890' },
      { phone: '+84901234567' },
      ...['id', 'email', 'role', 'isActive', 'unitId', 'password'].map((field) => ({
        fullName: 'Injected',
        [field]: 'x',
      })),
    ])
      await request(url)
        .patch('/api/v1/auth/me')
        .auth(pair.accessToken, { type: 'bearer' })
        .send(body)
        .expect(400);
    expect(await db.getRepository(User).findOneByOrFail({ id: pair.user.id })).toEqual(before);
  });

  it('keeps Public independent of API key and throttling', async () => {
    await request(url).get('/api/v1/__e1-test/key').expect(401);
    await request(url).get('/api/v1/__e1-test/key').set('x-api-key', 'wrong').expect(401);
    await request(url)
      .get('/api/v1/__e1-test/key')
      .set('x-api-key', app.get(ConfigService).getOrThrow<string>('ALERT_API_KEY'))
      .expect(200);
    await request(url).get('/api/v1/__e1-test/throttle').expect(200);
    await request(url).get('/api/v1/__e1-test/throttle').expect(200);
    const result = await request(url).get('/api/v1/__e1-test/throttle').expect(429);
    expect(result.body).toMatchObject({ error: 'RATE_LIMIT_EXCEEDED' });
  });
});
