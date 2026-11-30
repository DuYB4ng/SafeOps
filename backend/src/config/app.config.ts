import { registerAs } from '@nestjs/config';

export function parseCorsOrigins(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export default registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3001),
  apiPrefix: 'api',
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  slaCheckIntervalSeconds: Number(process.env.SLA_CHECK_INTERVAL_SECONDS ?? 30),
}));
