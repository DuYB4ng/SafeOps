import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import { AlertSource, AlertStatus, IncidentPriority, UserRole } from '../src/common/enums';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { User } from '../src/modules/users/entities/user.entity';

describe('Alert queue on PostgreSQL', () => {
  const url = '/api/v1/alerts';
  let app: INestApplication;
  let server: Server;
  let db: DataSource;

  beforeAll(async () => {
    if (process.env.SAFEOPS_E1_TEST_ISOLATED !== '1') {
      throw new Error('Configure a dedicated E2E database first; see backend/README.md');
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    server = app.getHttpServer() as Server;
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function authorization(role: UserRole) {
    const actor = await db.manager.save(
      db.manager.create(User, {
        email: `${randomUUID()}@example.test`,
        fullName: 'Queue test',
        isActive: true,
        passwordHash: 'unused',
        role,
      }),
    );
    return `Bearer ${await app.get(JwtService).signAsync({ sub: actor.id })}`;
  }

  it('requires JWT and limits access to queue roles', async () => {
    await request(server).get(url).expect(401);
    const reporter = await authorization(UserRole.REPORTER);
    await request(server).get(url).set('Authorization', reporter).expect(403);
  });

  it('sorts by priority then oldest first, filters status, and omits soft-deleted alerts', async () => {
    const base = {
      latitude: 0,
      longitude: 0,
      source: AlertSource.AUTOMATED,
      status: AlertStatus.NEW,
    };
    const older = new Date('2026-12-11T11:00:00Z');
    const newer = new Date('2026-12-11T11:05:00Z');
    const fixtures = db.manager.create(Alert, [
      { ...base, description: 'unclassified', receivedAt: older },
      { ...base, description: 'newer high', receivedAt: newer, priority: IncidentPriority.HIGH },
      { ...base, description: 'older high', receivedAt: older, priority: IncidentPriority.HIGH },
      { ...base, description: 'critical', receivedAt: newer, priority: IncidentPriority.CRITICAL },
      { ...base, description: 'dismissed', receivedAt: older, status: AlertStatus.DISMISSED },
      { ...base, description: 'deleted', receivedAt: older, deletedAt: newer },
    ]);
    const rows = await db.manager.save(fixtures);
    const operator = await authorization(UserRole.OPERATOR);
    const commander = await authorization(UserRole.COMMANDER);
    const first = await request(server)
      .get(url)
      .query({ limit: 2 })
      .set('Authorization', operator)
      .expect(200);
    expect(first.body).toMatchObject({
      data: [{ id: rows[3].id }, { id: rows[2].id }],
      meta: { total: 4, page: 1, limit: 2, totalPages: 2 },
    });
    const { data } = first.body as { data: Record<string, unknown>[] };
    expect(data[0]).not.toHaveProperty('reporter');
    expect(data[0]).not.toHaveProperty('reporterId');
    const second = await request(server)
      .get(url)
      .query({ page: 2, limit: 2 })
      .set('Authorization', commander)
      .expect(200);
    expect(second.body).toMatchObject({
      data: [{ id: rows[1].id }, { id: rows[0].id, priority: null }],
    });
    const handled = await request(server)
      .get(url)
      .query({ status: 'DISMISSED' })
      .set('Authorization', commander)
      .expect(200);
    expect(handled.body).toMatchObject({ data: [{ id: rows[4].id }], meta: { total: 1 } });
    await request(server)
      .get(url)
      .query({ status: 'OPEN' })
      .set('Authorization', operator)
      .expect(400);
  });
});
