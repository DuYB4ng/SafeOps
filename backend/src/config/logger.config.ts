import { registerAs } from '@nestjs/config';
import type { IncomingMessage } from 'node:http';
import type { Params } from 'nestjs-pino';
import { v7 as uuidv7 } from 'uuid';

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
      customProps: (req: IncomingMessage) => ({
        requestId: (req as IncomingMessage & { id?: string }).id,
      }),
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
          'req.body.credential',
          'req.body.nonce',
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
          '*.credential',
          '*.nonce',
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
