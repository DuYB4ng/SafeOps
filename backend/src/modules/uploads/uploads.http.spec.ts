import { GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  UnauthorizedException,
  VersioningType,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import type { Server } from 'node:http';
import { Readable } from 'node:stream';
import request from 'supertest';
import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../../common/interceptors/transform.interceptor';
import { MAX_EVIDENCE_BYTES } from './evidence-image';
import { UploadsModule } from './uploads.module';
import { DispatchEvidenceAccessService } from '../dispatch/dispatch-evidence-access.service';
import { AlertEvidenceAccessService } from '../alerts/alert-evidence-access.service';

const owner = '0193b515-7a00-7000-8000-000000000001';
const otherUser = '0193b515-7a00-7000-8000-000000000002';
const route = '/api/v1/uploads';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jbnkAAAAASUVORK5CYII=',
  'base64',
);

describe('Private evidence uploads over HTTP', () => {
  let app: INestApplication;
  let server: Server;
  const stored = new Map<string, { bytes: Buffer; mime: string }>();
  // The application uses only the SDK's promise overload.
  const transport: { send(command: GetObjectCommand | PutObjectCommand): Promise<unknown> } =
    S3Client.prototype;
  const send = jest.spyOn(transport, 'send');

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [
            () => ({
              R2_ACCOUNT_ID: '1'.repeat(32),
              R2_ACCESS_KEY_ID: 'test-key',
              R2_SECRET_ACCESS_KEY: 'test-secret',
              R2_BUCKET_NAME: 'test-evidence',
            }),
          ],
        }),
        UploadsModule,
      ],
      providers: [
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate(context: ExecutionContext) {
              const incoming = context
                .switchToHttp()
                .getRequest<Request & { user: { id: string } }>();
              const id = incoming.headers.authorization;
              if (id !== owner && id !== otherUser) throw new UnauthorizedException();
              incoming.user = { id };
              return true;
            },
          },
        },
      ],
    })
      .overrideProvider(DispatchEvidenceAccessService)
      .useValue({ ownerForRead: () => Promise.resolve(null) })
      .overrideProvider(AlertEvidenceAccessService)
      .useValue({ ownerForRead: () => Promise.resolve(null) })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();
    server = app.getHttpServer() as Server;
  });

  beforeEach(() => {
    stored.clear();
    send.mockReset().mockImplementation((command: unknown) => {
      if (command instanceof PutObjectCommand) {
        const { Body, Bucket, ContentType, Key } = command.input;
        if (!Buffer.isBuffer(Body) || !ContentType || !Key || Bucket !== 'test-evidence') {
          return Promise.reject(new Error('Unexpected upload request'));
        }
        stored.set(Key, { bytes: Body, mime: ContentType });
        return Promise.resolve({});
      }
      if (command instanceof GetObjectCommand) {
        const file = stored.get(command.input.Key ?? '');
        if (!file) {
          return Promise.reject(
            new NoSuchKey({ message: 'No such key', $metadata: { httpStatusCode: 404 } }),
          );
        }
        return Promise.resolve({
          Body: Readable.from([file.bytes]),
          ContentLength: file.bytes.length,
          ContentType: file.mime,
        });
      }
      return Promise.reject(new Error('Unexpected R2 command'));
    });
  });

  afterAll(async () => {
    send.mockRestore();
    await app?.close();
  });

  it('stores the image under an owner-scoped UUID and streams it only to the uploader', async () => {
    const upload = await request(server)
      .post(route)
      .set('Authorization', owner)
      .attach('file', png, { filename: 'evidence.png', contentType: 'image/png' })
      .expect(201);
    const { data } = upload.body as { data: { id: string; filePath: string } };
    expect(data).toMatchObject({
      originalName: 'evidence.png',
      fileSize: png.length,
      mimeType: 'image/png',
      filePath: `${route}/${data.id}`,
    });
    expect([...stored.keys()]).toEqual([`evidence/${owner}/${data.id}`]);

    const download = await request(server)
      .get(data.filePath)
      .set('Authorization', owner)
      .expect(200)
      .expect('Content-Type', 'image/png')
      .expect('Cache-Control', 'private, no-store');
    expect(download.body).toEqual(png);
    await request(server).get(data.filePath).set('Authorization', otherUser).expect(404);
    await request(server).get(data.filePath).expect(401);
    await request(server).post(route).attach('file', png, 'evidence.png').expect(401);
  });

  it('rejects missing files, extra files, MIME mismatches and invalid IDs before accessing R2', async () => {
    await request(server).post(route).set('Authorization', owner).expect(400);
    await request(server)
      .post(route)
      .set('Authorization', owner)
      .attach('file', png, 'one.png')
      .attach('file', png, 'two.png')
      .expect(400);
    await request(server)
      .post(route)
      .set('Authorization', owner)
      .attach('file', png, { filename: 'wrong.jpg', contentType: 'image/jpeg' })
      .expect(400);
    await request(server).get(`${route}/invalid`).set('Authorization', owner).expect(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('accepts exactly 5 MiB and rejects a larger file with 400', async () => {
    const atLimit = Buffer.alloc(MAX_EVIDENCE_BYTES);
    png.copy(atLimit);
    await request(server)
      .post(route)
      .set('Authorization', owner)
      .attach('file', atLimit, 'evidence.png')
      .expect(201);
    await request(server)
      .post(route)
      .set('Authorization', owner)
      .attach('file', Buffer.concat([atLimit, Buffer.from([0])]), 'large.png')
      .expect(400);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('returns a safe 503 when the storage request fails', async () => {
    send.mockImplementationOnce(() => Promise.reject(new Error('private upstream diagnostics')));
    const response = await request(server)
      .post(route)
      .set('Authorization', owner)
      .attach('file', png, 'evidence.png')
      .expect(503);
    expect(response.body).toMatchObject({ success: false, error: 'SERVICE_UNAVAILABLE' });
    expect(response.text).not.toContain('private upstream diagnostics');
  });
});
