import { registerAs } from '@nestjs/config';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import { v7 as uuidv7 } from 'uuid';
import { responseLogContext } from '../shared/helpers/http-log-context';

function requestSummary(
  req: IncomingMessage & { originalUrl?: string },
  res: ServerResponse,
  { responseTime }: { responseTime: number },
) {
  return {
    method: req.method,
    path: (req.originalUrl ?? req.url)?.split('?', 1)[0],
    statusCode: res.statusCode,
    responseTime,
    ...responseLogContext.get(res),
  };
}

export function buildLoggerOptions(nodeEnv = process.env.NODE_ENV ?? 'development'): Params {
  const isProduction = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';

  return {
    pinoHttp: {
      level: process.env.LOG_LEVEL ?? (isProduction ? 'info' : isTest ? 'silent' : 'debug'),
      genReqId: (req: IncomingMessage) => {
        const headerId = req.headers['x-request-id'];
        if (typeof headerId === 'string' && headerId.trim().length > 0) {
          return headerId.trim();
        }
        return uuidv7();
      },
      quietReqLogger: true,
      quietResLogger: true,
      customAttributeKeys: { reqId: 'requestId' },
      customLogLevel: (_req, res, error) => {
        if (error || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      customSuccessObject: requestSummary,
      customErrorObject: (req, res, _error, timing: { responseTime: number }) =>
        requestSummary(req, res, timing),
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.headers["x-api-key"]',
          'req.body.password',
          'req.body.currentPassword',
          'req.body.newPassword',
          'req.body.token',
          'req.body.refreshToken',
          'res.body.accessToken',
          'res.body.refreshToken',
          'res.body.data.accessToken',
          'res.body.data.refreshToken',
          'res.headers["set-cookie"]',
          '*.password',
          '*.passwordHash',
          '*.currentPassword',
          '*.newPassword',
          '*.token',
          '*.refreshToken',
          '*.accessToken',
        ],
        censor: '[REDACTED]',
      },
      transport:
        !isProduction && !isTest
          ? {
              target: 'pino-pretty',
              options: {
                colorize: true,
                singleLine: true,
                translateTime: 'SYS:standard',
              },
            }
          : undefined,
    },
  };
}

export default registerAs('logger', () => buildLoggerOptions());
