import { Controller, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createServer } from 'node:http';
import pinoHttp, { type Options } from 'pino-http';
import request from 'supertest';
import { UnitNotAvailableError } from '../common/errors/business.errors';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { workflowLogContext } from '../shared/helpers/http-log-context';
import { buildLoggerOptions } from './logger.config';

@Controller('dispatches')
class DispatchLoggingTestController {
  @Post()
  assign() {
    const error = new UnitNotAvailableError();
    workflowLogContext.set(error, {
      action: 'dispatch.assign',
      incidentId: 'incident-id',
      unitId: 'unit-id',
    });
    throw error;
  }
}

describe('HTTP request logging', () => {
  it.each([
    [200, 30],
    [404, 40],
    [500, 50],
  ])('logs only the request summary for HTTP %i', async (statusCode, level) => {
    const lines: string[] = [];
    const options = buildLoggerOptions('production').pinoHttp as Options;
    const logRequest = pinoHttp(
      { ...options, level: 'info', base: null, timestamp: false },
      { write: (line: string) => lines.push(line) },
    );
    const server = createServer((req, res) => {
      logRequest(req, res);
      res.statusCode = statusCode;
      res.setHeader('Set-Cookie', 'session=private-cookie');
      res.end('private response');
    });

    await request(server)
      .post('/api/v1/incidents?search=private-query')
      .set('x-request-id', 'test-request')
      .set('Authorization', 'Bearer private-token')
      .send({ password: 'private-password' })
      .expect(statusCode);

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toEqual({
      level,
      requestId: 'test-request',
      method: 'POST',
      path: '/api/v1/incidents',
      statusCode,
      responseTime: expect.any(Number) as number,
      msg: statusCode >= 500 ? 'request errored' : 'request completed',
    });
    expect(lines[0]).not.toContain('private-');
  });

  it('logs the business error code and workflow IDs from the exception filter', async () => {
    const lines: string[] = [];
    const module = await Test.createTestingModule({
      controllers: [DispatchLoggingTestController],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    const options = buildLoggerOptions('production').pinoHttp as Options;
    app.use(pinoHttp({ ...options, level: 'info' }, { write: (line) => lines.push(line) }));
    app.useGlobalFilters(new AllExceptionsFilter());
    try {
      await app.init();
      const server = app.getHttpServer() as ReturnType<typeof createServer>;
      const response = await request(server).post('/dispatches').expect(409);
      expect(response.body).toMatchObject({ error: 'UNIT_NOT_AVAILABLE' });
      expect(response.body).not.toHaveProperty('unitId');
      expect(lines).toHaveLength(1);
      expect(JSON.parse(lines[0])).toMatchObject({
        errorCode: 'UNIT_NOT_AVAILABLE',
        action: 'dispatch.assign',
        incidentId: 'incident-id',
        unitId: 'unit-id',
      });
    } finally {
      await app.close();
    }
  });
});
