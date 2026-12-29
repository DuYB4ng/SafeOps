import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import { UserRole } from '../src/common/enums';
import { GoogleIdentityService } from '../src/modules/auth/google-identity.service';
import { User } from '../src/modules/users/entities/user.entity';

// Only the external Google verification boundary is mocked. Transactions, locks,
// migrations, account storage, JWT issuance and HTTP guards use the real app/DB.
describe('Google signup HTTP + isolated PostgreSQL', () => {
  let app: INestApplication;
  let db: DataSource;
  let url: string;
  const suffix = randomUUID();
  const nonce = 'a'.repeat(64);
  const verify = jest.fn();
  const profile = (response: { body: unknown }) =>
    (response.body as { data: { user: { id: string; role: UserRole; unitId: string | null } } })
      .data.user;
  const identity = (key: string) => ({
    subject: `google-${key}-${suffix}`,
    email: `google-${key}-${suffix}@gmail.com`,
    fullName: 'Google Reporter',
    authoritativeEmail: true,
  });
  const login = (credential = 'verified-token') =>
    request(url).post('/api/v1/auth/google').send({ credential, nonce });

  beforeAll(async () => {
    if (process.env.SAFEOPS_E1_TEST_ISOLATED !== '1')
      throw new Error('Dedicated isolated E2E database required');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GoogleIdentityService)
      .useValue({ verify })
      .compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    db = app.get(DataSource);
  }, 30000);

  afterAll(async () => {
    if (app) await app.close();
  });

  it('creates only one REPORTER across concurrent first logins and preserves DB role later', async () => {
    const claims = identity('concurrent');
    verify.mockResolvedValue(claims);
    const responses = await Promise.all([login(), login(), login()]);
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(profile(response).role).toBe(UserRole.REPORTER);
      expect(profile(response).unitId).toBeNull();
      expect(profile(response)).not.toHaveProperty('passwordHash');
      expect(profile(response)).not.toHaveProperty('googleSubject');
    }
    const repo = db.getRepository(User);
    expect(await repo.countBy({ googleSubject: claims.subject })).toBe(1);
    const user = await repo.findOneByOrFail({ googleSubject: claims.subject });
    await repo.update(user.id, { role: UserRole.OPERATOR });
    const returning = await login().expect(200);
    expect(profile(returning).id).toBe(user.id);
    expect(profile(returning).role).toBe(UserRole.OPERATOR);
  });

  it('rejects a locked or deleted linked account without recreating it', async () => {
    const claims = identity('blocked');
    verify.mockResolvedValue(claims);
    await login().expect(200);
    const repo = db.getRepository(User);
    const user = await repo.findOneByOrFail({ googleSubject: claims.subject });
    await repo.update(user.id, { isActive: false });
    await login().expect(401);
    await repo.softDelete(user.id);
    await login().expect(401);
    expect(await repo.count({ where: { googleSubject: claims.subject }, withDeleted: true })).toBe(
      1,
    );
  });

  it('never links an existing email to another Google subject', async () => {
    const claims = identity('collision');
    verify.mockResolvedValue(claims);
    await login().expect(200);
    verify.mockResolvedValue({ ...claims, subject: `different-${claims.subject}` });
    const response = await login().expect(409);
    expect((response.body as { error: string }).error).toBe('GOOGLE_ACCOUNT_NOT_LINKED');
    expect(await db.getRepository(User).countBy({ email: claims.email })).toBe(1);
  });

  it('rolls back the new account when issuing its session fails', async () => {
    const claims = identity('rollback');
    verify.mockResolvedValue(claims);
    const sign = jest
      .spyOn(app.get(JwtService), 'signAsync')
      .mockRejectedValueOnce(new Error('test signing failure'));
    try {
      await login().expect(500);
      expect(await db.getRepository(User).countBy({ email: claims.email })).toBe(0);
    } finally {
      sign.mockRestore();
    }
  });

  it('rejects role injection at HTTP validation before identity verification', async () => {
    verify.mockClear();
    await request(url)
      .post('/api/v1/auth/google')
      .send({ credential: 'token', nonce, role: 'ADMIN' })
      .expect(400);
    expect(verify).not.toHaveBeenCalled();
  });
});
