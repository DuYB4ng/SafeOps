import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response as ExpressResponse } from 'express';
import request from 'supertest';
import type { App } from 'supertest/types';
import { UserRole } from '../../common/enums';
import { AllExceptionsFilter } from '../../common/filters/all-exceptions.filter';
import { RolesGuard } from '../../common/guards/roles.guard';
import { TransformInterceptor } from '../../common/interceptors/transform.interceptor';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { RoutingController } from './routing.controller';
import { RoutingService } from './routing.service';

describe('RoutingController (HTTP contract & RBAC)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [RoutingController],
      providers: [
        RoutingService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              if (key === 'TOMTOM_API_KEY') return 'test-tomtom-secret';
              if (key === 'TOMTOM_TIMEOUT_MS') return 5000;
              return undefined;
            },
          },
        },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(
      (req: Request & { user?: AuthenticatedUser }, _res: ExpressResponse, next: NextFunction) => {
        const roleHeader = req.header('x-test-role') as UserRole | undefined;
        if (roleHeader) {
          req.user = {
            id: '0193b515-7a00-7000-8000-000000000001',
            email: 'user@safeops.local',
            fullName: 'Test User',
            phone: null,
            role: roleHeader,
            unitId:
              roleHeader === UserRole.RESPONDER ? '0193b515-7a00-7000-8000-000000000002' : null,
            isActive: true,
          };
        }
        next();
      },
    );
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows OPERATOR, COMMANDER, ADMIN, and RESPONDER while rejecting REPORTER with 403 FORBIDDEN_ROLE', async () => {
    for (const role of [
      UserRole.OPERATOR,
      UserRole.COMMANDER,
      UserRole.ADMIN,
      UserRole.RESPONDER,
    ]) {
      const res = await request(app.getHttpServer())
        .get('/api/v1/routing/status')
        .set('x-test-role', role);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        success: true,
        statusCode: 200,
        data: { provider: 'TOMTOM', enabled: true },
      });
    }

    const forbidden = await request(app.getHttpServer())
      .get('/api/v1/routing/status')
      .set('x-test-role', UserRole.REPORTER);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toMatchObject({
      success: false,
      statusCode: 403,
      error: 'FORBIDDEN_ROLE',
    });
  });

  it('enforces strict DTO validation on status, directions, and traffic-tiles', async () => {
    const extraOnStatus = await request(app.getHttpServer())
      .get('/api/v1/routing/status?unexpected=1')
      .set('x-test-role', UserRole.OPERATOR);
    expect(extraOnStatus.status).toBe(400);
    expect(extraOnStatus.body).toMatchObject({ error: 'VALIDATION_FAILED' });

    const blankCoord = await request(app.getHttpServer())
      .get(
        '/api/v1/routing/directions?originLat=&originLng=106.66&destinationLat=10.77&destinationLng=106.67',
      )
      .set('x-test-role', UserRole.OPERATOR);
    expect(blankCoord.status).toBe(400);

    const outOfRangeLat = await request(app.getHttpServer())
      .get(
        '/api/v1/routing/directions?originLat=95&originLng=106.66&destinationLat=10.77&destinationLng=106.67',
      )
      .set('x-test-role', UserRole.OPERATOR);
    expect(outOfRangeLat.status).toBe(400);

    const invalidZoom = await request(app.getHttpServer())
      .get('/api/v1/routing/traffic-tiles/5/10/10')
      .set('x-test-role', UserRole.COMMANDER);
    expect(invalidZoom.status).toBe(400);
  });

  it('streams binary PNG traffic tiles without JSON envelope wrapping', async () => {
    const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'image/png' },
      arrayBuffer: () => Promise.resolve(pngBytes.buffer),
    } as unknown as Response);

    const res = await request(app.getHttpServer())
      .get('/api/v1/routing/traffic-tiles/15/26089/15389')
      .set('x-test-role', UserRole.RESPONDER);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
    expect(res.headers['cache-control']).toBe('private, max-age=60');
    expect(Buffer.compare(res.body as Buffer, Buffer.from(pngBytes))).toBe(0);
  });
});
