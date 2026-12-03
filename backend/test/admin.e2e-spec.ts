import { INestApplication } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { compare, hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import { UserRole, UnitType } from '../src/common/enums';
import { DomainEvents, UserSessionsInvalidatedEvent } from '../src/common/events/domain-events';
import { RefreshToken } from '../src/modules/auth/entities/refresh-token.entity';
import { IncidentType } from '../src/modules/incident-types/entities/incident-type.entity';
import { Unit } from '../src/modules/units/entities/unit.entity';
import { User } from '../src/modules/users/entities/user.entity';

interface Profile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  unitId: string | null;
  isActive: boolean;
}
interface Pair {
  accessToken: string;
  refreshToken: string;
  user: Profile;
}
interface Envelope<T> {
  data: T;
  meta: { total: number; page: number; limit: number; totalPages: number };
}

describe('E2 Admin HTTP + PostgreSQL (E0 schema / E1 real authentication)', () => {
  let app: INestApplication;
  let db: DataSource;
  let url: string;
  let admin: Pair;
  let unitId: string;
  let deletedUnitId: string;
  const suffix = randomUUID();
  const password = 'E2-test-password-123!';
  const events: UserSessionsInvalidatedEvent[] = [];
  const accounts = new Map<UserRole, Pair>();
  const authorization = () => `Bearer ${admin.accessToken}`;
  const profile = (response: request.Response) => (response.body as Envelope<Profile>).data;

  async function login(email: string): Promise<Pair> {
    const response = await request(url)
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return (response.body as Envelope<Pair>).data;
  }

  async function create(
    role = UserRole.OPERATOR,
    extra: Record<string, unknown> = {},
  ): Promise<Profile> {
    const response = await request(url)
      .post('/api/v1/users')
      .set('Authorization', authorization())
      .send({
        email: `${randomUUID()}@example.test`,
        password,
        fullName: 'E2 Internal',
        role,
        ...extra,
      })
      .expect(201);
    return profile(response);
  }

  beforeAll(async () => {
    if (process.env.SAFEOPS_E1_TEST_ISOLATED !== '1')
      throw new Error('Use pnpm test:e2e; disposable PostgreSQL required');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    db = app.get(DataSource);
    app
      .get(EventEmitter2)
      .on(DomainEvents.USER_SESSIONS_INVALIDATED, (event: UserSessionsInvalidatedEvent) => {
        events.push(event);
      });
    const units = db.getRepository(Unit);
    unitId = (await units.save(units.create({ name: `E2-${suffix}`, type: UnitType.SECURITY }))).id;
    deletedUnitId = (
      await units.save(units.create({ name: `E2-deleted-${suffix}`, type: UnitType.MEDICAL }))
    ).id;
    await units.softDelete(deletedUnitId);
    const users = db.getRepository(User);
    const passwordHash = await hash(password, 10);
    for (const role of Object.values(UserRole)) {
      const user = await users.save(
        users.create({
          email: `e2-${role}-${suffix}@example.test`,
          passwordHash,
          fullName: `E2 ${role}`,
          role,
          unitId: role === UserRole.RESPONDER ? unitId : null,
          isActive: true,
        }),
      );
      accounts.set(role, await login(user.email));
    }
    admin = accounts.get(UserRole.ADMIN)!;
  }, 30000);

  afterAll(async () => {
    if (app) await app.close();
  });

  it('requires real authentication and enforces every admin route for all four non-admin roles', async () => {
    const routes: [string, string, object][] = [
      ['get', '/users', {}],
      ['post', '/users', {}],
      ['get', `/users/${admin.user.id}`, {}],
      ['patch', `/users/${admin.user.id}`, {}],
      ['patch', `/users/${admin.user.id}/role`, {}],
      ['patch', `/users/${admin.user.id}/status`, {}],
      ['get', '/users/unit-options', {}],
      ['post', '/incident-types', {}],
      ['patch', `/incident-types/${randomUUID()}`, {}],
      ['delete', `/incident-types/${randomUUID()}`, {}],
    ];
    for (const [method, path, body] of routes) {
      const call = (token?: string) => {
        const agent = request(url);
        const req =
          method === 'get'
            ? agent.get(`/api/v1${path}`)
            : method === 'post'
              ? agent.post(`/api/v1${path}`)
              : method === 'delete'
                ? agent.delete(`/api/v1${path}`)
                : agent.patch(`/api/v1${path}`);
        if (token) req.set('Authorization', `Bearer ${token}`);
        return req.send(body);
      };
      await call().expect(401);
      for (const [role, pair] of accounts)
        if (role !== UserRole.ADMIN) await call(pair.accessToken).expect(403);
    }
  });

  it('creates canonical internal users using bcrypt 10 without exposing passwords or hashes', async () => {
    const email = `internal-${suffix}@example.test`;
    const user = await create(UserRole.RESPONDER, {
      email: `  ${email.toUpperCase()}  `,
      fullName: '  Responder  ',
      unitId,
    });
    expect(user).toMatchObject({ email, fullName: 'Responder', role: 'RESPONDER', unitId });
    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('password');
    const saved = await db
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: user.id })
      .getOneOrFail();
    expect(saved.passwordHash).toMatch(/^\$2[ab]\$10\$/);
    expect(await compare(password, saved.passwordHash)).toBe(true);
    const pair = await login(email);
    expect(pair.user.unitId).toBe(unitId);
    const detail = await request(url)
      .get(`/api/v1/users/${user.id}`)
      .set('Authorization', authorization())
      .expect(200);
    expect(detail.text).not.toMatch(/password|tokenHash/);
  });

  it('rejects missing/nonexistent/deleted responder units and units on other roles', async () => {
    for (const extra of [
      {},
      { unitId: null },
      { unitId: randomUUID() },
      { unitId: deletedUnitId },
    ]) {
      await request(url)
        .post('/api/v1/users')
        .set('Authorization', authorization())
        .send({
          email: `${randomUUID()}@example.test`,
          password,
          fullName: 'Responder',
          role: 'RESPONDER',
          ...extra,
        })
        .expect(422);
    }
    await request(url)
      .post('/api/v1/users')
      .set('Authorization', authorization())
      .send({
        email: `${randomUUID()}@example.test`,
        password,
        fullName: 'Operator',
        role: 'OPERATOR',
        unitId,
      })
      .expect(422);
    const response = await request(url)
      .get('/api/v1/users/unit-options')
      .set('Authorization', authorization())
      .expect(200);
    expect((response.body as Envelope<{ id: string }[]>).data.map((unit) => unit.id)).toContain(
      unitId,
    );
    expect(response.text).not.toContain(deletedUnitId);
    expect(response.text).not.toContain('contactInfo');
  });

  it('returns 409 for canonical, legacy case variants and concurrent duplicate emails', async () => {
    const user = await create();
    const input = {
      email: user.email.toUpperCase(),
      password,
      fullName: 'Duplicate',
      role: 'OPERATOR',
    };
    await request(url)
      .post('/api/v1/users')
      .set('Authorization', authorization())
      .send(input)
      .expect(409);
    const email = `${randomUUID()}@example.test`;
    const results = await Promise.all(
      [1, 2].map(() =>
        request(url)
          .post('/api/v1/users')
          .set('Authorization', authorization())
          .send({ ...input, email }),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    await db.getRepository(User).update(user.id, { email: user.email.toUpperCase() });
    await request(url)
      .post('/api/v1/users')
      .set('Authorization', authorization())
      .send({ ...input, email: user.email })
      .expect(409);
  });

  it('paginates and combines role/status/search filters, treating search wildcards literally', async () => {
    const marker = `Filter-${suffix}`;
    const first = await create(UserRole.OPERATOR, { fullName: marker });
    await create(UserRole.OPERATOR, { fullName: marker });
    await create(UserRole.COMMANDER, { fullName: marker });
    await request(url)
      .patch(`/api/v1/users/${first.id}/status`)
      .set('Authorization', authorization())
      .send({ isActive: false })
      .expect(200);
    const result = await request(url)
      .get('/api/v1/users')
      .set('Authorization', authorization())
      .query({
        role: 'OPERATOR',
        isActive: 'true',
        search: marker.toUpperCase(),
        page: 1,
        limit: 1,
      })
      .expect(200);
    expect((result.body as Envelope<Profile[]>).meta).toEqual({
      page: 1,
      limit: 1,
      total: 1,
      totalPages: 1,
    });
    expect((result.body as Envelope<Profile[]>).data).toHaveLength(1);
    const inactive = await request(url)
      .get('/api/v1/users')
      .set('Authorization', authorization())
      .query({ search: marker, isActive: 'false' })
      .expect(200);
    expect((inactive.body as Envelope<Profile[]>).data.map((item) => item.id)).toEqual([first.id]);
    const literal = await request(url)
      .get('/api/v1/users')
      .set('Authorization', authorization())
      .query({ search: `%_${suffix}` })
      .expect(200);
    expect((literal.body as Envelope<Profile[]>).data).toEqual([]);
    expect(result.text).not.toMatch(/passwordHash|password_hash|tokenHash/);
  });

  it('validates IDs, pagination, strict booleans, password bytes and forbids privilege injection', async () => {
    const user = await create();
    for (const query of [
      { page: 0 },
      { limit: 101 },
      { page: 'x' },
      { isActive: '0' },
      { role: 'ROOT' },
    ])
      await request(url)
        .get('/api/v1/users')
        .set('Authorization', authorization())
        .query(query)
        .expect(400);
    for (const isActive of ['false', 0, null])
      await request(url)
        .patch(`/api/v1/users/${user.id}/status`)
        .set('Authorization', authorization())
        .send({ isActive })
        .expect(400);
    for (const change of [
      { fullName: null },
      { fullName: 123 },
      { role: 'ADMIN' },
      { email: 'new@example.test' },
      { passwordHash: 'private' },
      { isActive: false },
    ])
      await request(url)
        .patch(`/api/v1/users/${user.id}`)
        .set('Authorization', authorization())
        .send(change)
        .expect(400);
    for (const change of [
      { password: 'short' },
      { password: '😀'.repeat(19) },
      { fullName: 123 },
      { role: 'ROOT' },
      { unitId: 'bad' },
    ])
      await request(url)
        .post('/api/v1/users')
        .set('Authorization', authorization())
        .send({
          email: `${randomUUID()}@example.test`,
          password,
          fullName: 'Valid',
          role: 'OPERATOR',
          ...change,
        })
        .expect(400);
    await request(url)
      .get('/api/v1/users/bad-id')
      .set('Authorization', authorization())
      .expect(400);
    await request(url)
      .get(`/api/v1/users/${randomUUID()}`)
      .set('Authorization', authorization())
      .expect(404);
  });

  it('updates only profile fields and excludes soft-deleted users', async () => {
    const user = await create();
    await request(url)
      .patch(`/api/v1/users/${user.id}`)
      .set('Authorization', authorization())
      .send({ fullName: ' Updated ', phone: '+84901234567' })
      .expect(200);
    const response = await request(url)
      .patch(`/api/v1/users/${user.id}`)
      .set('Authorization', authorization())
      .send({ phone: null })
      .expect(200);
    expect(profile(response)).toMatchObject({ fullName: 'Updated', role: 'OPERATOR' });
    expect((response.body as Envelope<{ phone: null }>).data.phone).toBeNull();
    await db.getRepository(User).softDelete(user.id);
    for (const path of [
      `/users/${user.id}`,
      `/users/${user.id}/role`,
      `/users/${user.id}/status`,
    ]) {
      const call = path.endsWith('/role')
        ? { role: 'OPERATOR' }
        : path.endsWith('/status')
          ? { isActive: false }
          : { fullName: 'No' };
      await request(url)
        .patch(`/api/v1${path}`)
        .set('Authorization', authorization())
        .send(call)
        .expect(404);
    }
    const responseList = await request(url)
      .get('/api/v1/users')
      .set('Authorization', authorization())
      .query({ search: user.email })
      .expect(200);
    expect((responseList.body as Envelope<Profile[]>).data).toEqual([]);
  });

  it('changes role atomically, revokes every device refresh token and immediately updates REST permissions', async () => {
    const user = await create(UserRole.ADMIN);
    const first = await login(user.email);
    const second = await login(user.email);
    const count = events.length;
    const response = await request(url)
      .patch(`/api/v1/users/${user.id}/role`)
      .set('Authorization', authorization())
      .send({ role: 'RESPONDER', unitId })
      .expect(200);
    expect(profile(response)).toMatchObject({ role: 'RESPONDER', unitId });
    expect(events.slice(count)).toHaveLength(1);
    expect(events[count]).toMatchObject({ userId: user.id, reason: 'ROLE_CHANGED' });
    expect(
      await db.getRepository(RefreshToken).countBy({ userId: user.id, isRevoked: false }),
    ).toBe(0);
    for (const pair of [first, second])
      await request(url)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: pair.refreshToken })
        .expect(401);
    await request(url)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${first.accessToken}`)
      .expect(403);
    const me = await request(url)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${first.accessToken}`)
      .expect(200);
    expect(profile(me)).toMatchObject({ role: 'RESPONDER', unitId });
    const changed = await request(url)
      .patch(`/api/v1/users/${user.id}/role`)
      .set('Authorization', authorization())
      .send({ role: 'COMMANDER' })
      .expect(200);
    expect(profile(changed).unitId).toBeNull();
  });

  it('rejects invalid role assignments without mutating the account, sessions or events', async () => {
    const user = await create();
    const pair = await login(user.email);
    const count = events.length;
    for (const extra of [{}, { unitId: randomUUID() }, { unitId: deletedUnitId }])
      await request(url)
        .patch(`/api/v1/users/${user.id}/role`)
        .set('Authorization', authorization())
        .send({ role: 'RESPONDER', ...extra })
        .expect(422);
    expect((await db.getRepository(User).findOneByOrFail({ id: user.id })).role).toBe(
      UserRole.OPERATOR,
    );
    expect(events).toHaveLength(count);
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(200);
  });

  it('revokes sessions when a responder moves units and emits only after commit', async () => {
    const user = await create(UserRole.RESPONDER, { unitId });
    const pair = await login(user.email);
    const units = db.getRepository(Unit);
    const next = await units.save(
      units.create({ name: `E2-next-${suffix}`, type: UnitType.MEDICAL }),
    );
    const committed: Promise<string | null>[] = [];
    const listener = (event: UserSessionsInvalidatedEvent) => {
      if (event.userId === user.id)
        committed.push(
          db
            .getRepository(User)
            .findOneByOrFail({ id: user.id })
            .then((item) => item.unitId),
        );
    };
    app.get(EventEmitter2).on(DomainEvents.USER_SESSIONS_INVALIDATED, listener);
    try {
      await request(url)
        .patch(`/api/v1/users/${user.id}`)
        .set('Authorization', authorization())
        .send({ unitId: next.id })
        .expect(200);
      expect(await Promise.all(committed)).toEqual([next.id]);
      expect(events.at(-1)).toMatchObject({ userId: user.id, reason: 'UNIT_CHANGED' });
      await request(url)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: pair.refreshToken })
        .expect(401);
    } finally {
      app.get(EventEmitter2).off(DomainEvents.USER_SESSIONS_INVALIDATED, listener);
    }
  });

  it('blocks self-lock; lock denies old JWT/login/refresh and unlock never revives revoked tokens', async () => {
    await request(url)
      .patch(`/api/v1/users/${admin.user.id}/status`)
      .set('Authorization', authorization())
      .send({ isActive: false })
      .expect(422);
    const user = await create();
    const pair = await login(user.email);
    await request(url)
      .patch(`/api/v1/users/${user.id}/status`)
      .set('Authorization', authorization())
      .send({ isActive: false })
      .expect(200);
    expect(events.at(-1)).toMatchObject({ userId: user.id, reason: 'ACCOUNT_LOCKED' });
    await request(url)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${pair.accessToken}`)
      .expect(401);
    await request(url).post('/api/v1/auth/login').send({ email: user.email, password }).expect(401);
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(401);
    await request(url)
      .patch(`/api/v1/users/${user.id}/status`)
      .set('Authorization', authorization())
      .send({ isActive: true })
      .expect(200);
    await request(url)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(401);
    await login(user.email);
  });

  it('rolls back user changes and emits nothing when PostgreSQL rejects session revocation', async () => {
    const user = await create();
    await login(user.email);
    const count = events.length;
    await db.query(
      `CREATE FUNCTION e2_fail_revoke() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id = '${user.id}'::uuid THEN RAISE EXCEPTION 'private E2 database failure'; END IF; RETURN NEW; END $$`,
    );
    await db.query(
      'CREATE TRIGGER e2_fail_revoke BEFORE UPDATE ON refresh_tokens FOR EACH ROW EXECUTE FUNCTION e2_fail_revoke()',
    );
    try {
      const response = await request(url)
        .patch(`/api/v1/users/${user.id}/status`)
        .set('Authorization', authorization())
        .send({ isActive: false })
        .expect(500);
      expect(response.text).not.toContain('private E2');
      expect((await db.getRepository(User).findOneByOrFail({ id: user.id })).isActive).toBe(true);
      expect(
        await db.getRepository(RefreshToken).countBy({ userId: user.id, isRevoked: false }),
      ).toBe(1);
      expect(events).toHaveLength(count);
    } finally {
      await db.query('DROP TRIGGER e2_fail_revoke ON refresh_tokens');
      await db.query('DROP FUNCTION e2_fail_revoke()');
    }
  });

  it('serializes concurrent refresh and lock so no active refresh session survives', async () => {
    const user = await create();
    const pair = await login(user.email);
    const [refresh, lock] = await Promise.all([
      request(url).post('/api/v1/auth/refresh').send({ refreshToken: pair.refreshToken }),
      request(url)
        .patch(`/api/v1/users/${user.id}/status`)
        .set('Authorization', authorization())
        .send({ isActive: false }),
    ]);
    expect(lock.status).toBe(200);
    expect([200, 401]).toContain(refresh.status);
    expect(
      await db.getRepository(RefreshToken).countBy({ userId: user.id, isRevoked: false }),
    ).toBe(0);
  });

  it('creates/updates incident types, preserves suggestion order and returns deterministic catalog ordering', async () => {
    const response = await request(url)
      .post('/api/v1/incident-types')
      .set('Authorization', authorization())
      .send({
        code: `E2_${suffix.replaceAll('-', '').toUpperCase()}`,
        name: ' E2 Fire ',
        suggestedUnitTypes: ['FIRE_FIGHTING', 'SECURITY', 'MEDICAL'],
        displayOrder: 1,
      })
      .expect(201);
    const item = (response.body as Envelope<IncidentType>).data;
    expect(item.name).toBe('E2 Fire');
    expect(item.suggestedUnitTypes).toEqual(['FIRE_FIGHTING', 'SECURITY', 'MEDICAL']);
    await request(url)
      .post('/api/v1/incident-types')
      .set('Authorization', authorization())
      .send({ code: item.code, name: 'Duplicate', suggestedUnitTypes: [] })
      .expect(409);
    const updated = await request(url)
      .patch(`/api/v1/incident-types/${item.id}`)
      .set('Authorization', authorization())
      .send({ suggestedUnitTypes: ['MEDICAL', 'SECURITY'], description: 'note' })
      .expect(200);
    expect((updated.body as Envelope<IncidentType>).data.suggestedUnitTypes).toEqual([
      'MEDICAL',
      'SECURITY',
    ]);
    await request(url)
      .patch(`/api/v1/incident-types/${item.id}`)
      .set('Authorization', authorization())
      .send({ description: null })
      .expect(200);
    for (const pair of accounts.values()) {
      const list = await request(url)
        .get('/api/v1/incident-types')
        .set('Authorization', `Bearer ${pair.accessToken}`)
        .expect(200);
      expect((list.body as Envelope<IncidentType[]>).data.some((type) => type.id === item.id)).toBe(
        true,
      );
      await request(url)
        .get(`/api/v1/incident-types/${item.id}`)
        .set('Authorization', `Bearer ${pair.accessToken}`)
        .expect(200);
    }
    await request(url)
      .delete(`/api/v1/incident-types/${item.id}`)
      .set('Authorization', authorization())
      .expect(204);
    expect(
      await db.getRepository(IncidentType).findOneBy({ id: item.id, isActive: false }),
    ).not.toBeNull();
    const adminList = await request(url)
      .get('/api/v1/incident-types?includeInactive=true')
      .set('Authorization', authorization())
      .expect(200);
    expect(
      (adminList.body as Envelope<IncidentType[]>).data.some((type) => type.id === item.id),
    ).toBe(true);
    const reporterToken = accounts.get(UserRole.REPORTER)!.accessToken;
    const active = await request(url)
      .get('/api/v1/incident-types')
      .set('Authorization', `Bearer ${reporterToken}`)
      .expect(200);
    expect((active.body as Envelope<IncidentType[]>).data.some((type) => type.id === item.id)).toBe(
      false,
    );
    await request(url)
      .get('/api/v1/incident-types?isActive=false')
      .set('Authorization', `Bearer ${reporterToken}`)
      .expect(403);
    await request(url)
      .get(`/api/v1/incident-types/${item.id}`)
      .set('Authorization', `Bearer ${reporterToken}`)
      .expect(404);
    await request(url)
      .patch(`/api/v1/incident-types/${item.id}`)
      .set('Authorization', authorization())
      .send({ isActive: true })
      .expect(200);
  });

  it('supports empty and concurrent catalog patches without losing unrelated fields', async () => {
    const response = await request(url)
      .post('/api/v1/incident-types')
      .set('Authorization', authorization())
      .send({
        code: `P_${suffix.replaceAll('-', '').toUpperCase()}`,
        name: 'Before',
        suggestedUnitTypes: ['SECURITY'],
        displayOrder: 4,
      })
      .expect(201);
    const item = (response.body as Envelope<IncidentType>).data;
    await request(url)
      .patch(`/api/v1/incident-types/${item.id}`)
      .set('Authorization', authorization())
      .send({})
      .expect(200);
    const results = await Promise.all([
      request(url)
        .patch(`/api/v1/incident-types/${item.id}`)
        .set('Authorization', authorization())
        .send({ name: 'After' }),
      request(url)
        .patch(`/api/v1/incident-types/${item.id}`)
        .set('Authorization', authorization())
        .send({ suggestedUnitTypes: ['MEDICAL', 'SECURITY'] }),
    ]);
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    const saved = await db.getRepository(IncidentType).findOneByOrFail({ id: item.id });
    expect(saved).toMatchObject({
      name: 'After',
      suggestedUnitTypes: ['MEDICAL', 'SECURITY'],
      displayOrder: 4,
    });
    const list = await request(url)
      .get('/api/v1/incident-types?includeInactive=true')
      .set('Authorization', authorization())
      .expect(200);
    const catalog = (list.body as Envelope<IncidentType[]>).data;
    const ordered = [...catalog].sort(
      (a, b) =>
        a.displayOrder - b.displayOrder || a.code.localeCompare(b.code) || a.id.localeCompare(b.id),
    );
    expect(catalog.map((type) => type.id)).toEqual(ordered.map((type) => type.id));
    for (const change of [
      { code: null },
      { name: null },
      { suggestedUnitTypes: null },
      { isActive: null },
      { displayOrder: null },
    ])
      await request(url)
        .patch(`/api/v1/incident-types/${item.id}`)
        .set('Authorization', authorization())
        .send(change)
        .expect(400);
  });

  it('serializes concurrent role/profile changes and blocks refresh rotation across role revocation', async () => {
    const user = await create();
    const pair = await login(user.email);
    const [refresh, role, edit] = await Promise.all([
      request(url).post('/api/v1/auth/refresh').send({ refreshToken: pair.refreshToken }),
      request(url)
        .patch(`/api/v1/users/${user.id}/role`)
        .set('Authorization', authorization())
        .send({ role: 'COMMANDER' }),
      request(url)
        .patch(`/api/v1/users/${user.id}`)
        .set('Authorization', authorization())
        .send({ fullName: 'Concurrent profile' }),
    ]);
    expect([role.status, edit.status]).toEqual([200, 200]);
    expect([200, 401]).toContain(refresh.status);
    expect(
      await db.getRepository(RefreshToken).countBy({ userId: user.id, isRevoked: false }),
    ).toBe(0);
    expect(await db.getRepository(User).findOneByOrFail({ id: user.id })).toMatchObject({
      role: 'COMMANDER',
      fullName: 'Concurrent profile',
    });
  });

  it('validates incident type enums/order/booleans/nulls and missing resources', async () => {
    const base = { code: 'E2_VALID', name: 'Valid', suggestedUnitTypes: ['SECURITY'] };
    for (const change of [
      { code: 'invalid-code' },
      { name: 123 },
      { name: '' },
      { suggestedUnitTypes: ['OTHER'] },
      { suggestedUnitTypes: ['SECURITY', 'SECURITY'] },
      { suggestedUnitTypes: 'SECURITY' },
      { displayOrder: '1' },
      { displayOrder: -1 },
      { displayOrder: null },
      { isActive: 'false' },
      { isActive: null },
      { id: randomUUID() },
    ])
      await request(url)
        .post('/api/v1/incident-types')
        .set('Authorization', authorization())
        .send({ ...base, ...change })
        .expect(400);
    await request(url)
      .patch(`/api/v1/incident-types/${randomUUID()}`)
      .set('Authorization', authorization())
      .send({ name: 'Missing' })
      .expect(404);
    await request(url)
      .delete(`/api/v1/incident-types/${randomUUID()}`)
      .set('Authorization', authorization())
      .expect(404);
    await request(url)
      .get('/api/v1/incident-types/invalid')
      .set('Authorization', authorization())
      .expect(400);
  });
});
