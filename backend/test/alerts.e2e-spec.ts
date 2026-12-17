import { NotFoundException, StreamableFile, type INestApplication } from '@nestjs/common';
import { Readable } from 'node:stream';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { v7 as uuid } from 'uuid';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/bootstrap/setup-app';
import { UserRole } from '../src/common/enums';
import { DomainEvents } from '../src/common/events/domain-events';
import { Alert } from '../src/modules/alerts/entities/alert.entity';
import { AlertAttachment } from '../src/modules/alerts/entities/alert-attachment.entity';
import { UploadsService } from '../src/modules/uploads/uploads.service';
import { User } from '../src/modules/users/entities/user.entity';

describe('Reporter alerts on PostgreSQL', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let jwt: JwtService;
  const uploaded = new Map<string, string>();
  const path = '/api/v1/alerts';
  const input = {
    description: 'Smoke visible near the main entrance',
    latitude: 10.7625,
    longitude: 106.66,
  };

  async function user(role = UserRole.REPORTER) {
    const person = await db.manager.save(
      db.manager.create(User, {
        email: `s32-${randomUUID()}@example.test`,
        fullName: 'Test account',
        passwordHash: 'unused-in-jwt-test',
        role,
        isActive: true,
      }),
    );
    return { id: person.id, auth: `Bearer ${await jwt.signAsync({ sub: person.id })}` };
  }

  beforeAll(async () => {
    if (process.env.SAFEOPS_E1_TEST_ISOLATED !== '1') {
      throw new Error('Configure a dedicated E2E database first; see backend/README.md');
    }
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(UploadsService)
      .useValue({
        read: (ownerId: string, id: string) => {
          if (uploaded.get(id) !== ownerId) throw new NotFoundException();
          return Promise.resolve(
            new StreamableFile(Readable.from([Buffer.from('test-image')]), { type: 'image/png' }),
          );
        },
        describeOwned: (ownerId: string, id: string) => {
          if (uploaded.get(id) !== ownerId) throw new NotFoundException();
          return Promise.resolve({
            id,
            originalName: 'smoke.png',
            fileSize: 100,
            mimeType: 'image/png',
            filePath: `/api/v1/uploads/${id}`,
          });
        },
      })
      .compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    server = app.getHttpServer() as Server;
    db = app.get(DataSource);
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('commits the report and attachments before publishing an event, then scopes reads to its owner', async () => {
    const owner = await user();
    const other = await user();
    const image = uuid();
    uploaded.set(image, owner.id);
    const seen: Promise<string | undefined>[] = [];
    const emitter = app.get(EventEmitter2);
    const listener = ({ alertId }: { alertId: string }) => {
      seen.push(
        db.manager
          .existsBy(AlertAttachment, { alertId, id: image })
          .then((committed) => (committed ? alertId : undefined)),
      );
    };
    emitter.on(DomainEvents.ALERT_CREATED, listener);
    try {
      const result = await request(server)
        .post(path)
        .set('Authorization', owner.auth)
        .send({ ...input, attachmentIds: [image] })
        .expect(201);
      const { id } = (result.body as { data: { id: string } }).data;
      expect(await Promise.all(seen)).toEqual([id]);
      expect(result.body).toMatchObject({
        data: { status: 'NEW', source: 'REPORTER', priority: null, attachments: [{ id: image }] },
      });
      await request(server).get(`${path}/${id}`).set('Authorization', other.auth).expect(404);
      const list = await request(server)
        .get(`${path}/my-reports`)
        .query({ q: 'entrance', status: 'NEW', page: 1 })
        .set('Authorization', owner.auth)
        .expect(200);
      expect(list.body).toMatchObject({ data: [{ id }], meta: { total: 1 } });
      const empty = await request(server)
        .get(`${path}/my-reports`)
        .set('Authorization', other.auth)
        .expect(200);
      expect(empty.body).toMatchObject({ data: [], meta: { total: 0 } });
      const conflict = await request(server)
        .post(path)
        .set('Authorization', owner.auth)
        .send({ ...input, attachmentIds: [image] })
        .expect(409);
      expect(conflict.body).toMatchObject({ error: 'ATTACHMENT_ALREADY_LINKED' });
      expect(await db.manager.countBy(Alert, { reporterId: owner.id })).toBe(1);
      expect(await Promise.all(seen)).toEqual([id]);
    } finally {
      emitter.off(DomainEvents.ALERT_CREATED, listener);
    }
  });

  it('validates data, ownership and the Reporter role', async () => {
    const owner = await user();
    const operator = await user(UserRole.OPERATOR);
    await request(server).post(path).send(input).expect(401);
    await request(server).post(path).set('Authorization', operator.auth).send(input).expect(403);
    for (const invalid of [
      { latitude: true },
      { latitude: 91 },
      { description: ' ' },
      { attachmentIds: [uuid()] },
      { attachmentIds: Array.from({ length: 6 }, () => uuid()) },
    ]) {
      await request(server)
        .post(path)
        .set('Authorization', owner.auth)
        .send({ ...input, ...invalid })
        .expect(400);
    }
    expect(await db.manager.countBy(Alert, { reporterId: owner.id })).toBe(0);
  });

  it('lets Operator/Commander review linked Reporter photos without exposing other or unlinked uploads', async () => {
    const owner = await user();
    const other = await user();
    const operator = await user(UserRole.OPERATOR);
    const commander = await user(UserRole.COMMANDER);
    const admin = await user(UserRole.ADMIN);
    const image = uuid();
    const unlinked = uuid();
    uploaded.set(image, owner.id);
    uploaded.set(unlinked, owner.id);
    const created = await request(server)
      .post(path)
      .set('Authorization', owner.auth)
      .send({ ...input, attachmentIds: [image] })
      .expect(201);
    const id = (created.body as { data: { id: string } }).data.id;
    for (const actor of [operator, commander]) {
      const detail = await request(server)
        .get(`${path}/${id}`)
        .set('Authorization', actor.auth)
        .expect(200);
      expect(detail.body).toMatchObject({
        data: { id, attachments: [{ id: image, originalName: 'smoke.png' }] },
      });
      expect(JSON.stringify(detail.body)).not.toContain('passwordHash');
      const picture = await request(server)
        .get(`/api/v1/uploads/${image}`)
        .set('Authorization', actor.auth)
        .expect(200);
      expect(picture.headers['cache-control']).toBe('private, no-store');
      await request(server)
        .get(`/api/v1/uploads/${unlinked}`)
        .set('Authorization', actor.auth)
        .expect(404);
    }
    await request(server).get(`${path}/${id}`).set('Authorization', other.auth).expect(404);
    await request(server).get(`${path}/${id}`).set('Authorization', admin.auth).expect(403);
    await request(server)
      .get(`/api/v1/uploads/${image}`)
      .set('Authorization', other.auth)
      .expect(404);
    await request(server)
      .get(`/api/v1/uploads/${image}`)
      .set('Authorization', admin.auth)
      .expect(404);
    await request(server).get(`/api/v1/uploads/${image}`).expect(401);
    await db.manager.softDelete(Alert, id);
    await request(server).get(`${path}/${id}`).set('Authorization', operator.auth).expect(404);
    await request(server)
      .get(`/api/v1/uploads/${image}`)
      .set('Authorization', operator.auth)
      .expect(404);
    await request(server)
      .get(`/api/v1/uploads/${image}`)
      .set('Authorization', owner.auth)
      .expect(200);
  });

  it('serializes submissions so a reporter cannot exceed five reports in one minute', async () => {
    const owner = await user();
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        request(server).post(path).set('Authorization', owner.auth).send(input),
      ),
    );
    expect(results.map((response) => response.status).sort()).toEqual([
      201, 201, 201, 201, 201, 429,
    ]);
    expect(await db.manager.countBy(Alert, { reporterId: owner.id })).toBe(5);
  });
});
