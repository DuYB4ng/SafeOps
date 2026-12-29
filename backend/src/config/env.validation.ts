import { z } from 'zod';

const ttlPattern = /^[1-9]\d*[smhd]$/;

const booleanFalseSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .optional()
  .default(false)
  .transform((val) => val === true || val === 'true' || val === '1')
  .refine((val) => val === false, {
    message: 'POSTGRES_SYNCHRONIZE must always be false (use migrations instead)',
  });

const httpUrlListSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (value) =>
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .every((origin) => /^https?:\/\/.+/.test(origin)),
    { message: 'CORS_ORIGIN must contain valid http:// or https:// origins' },
  );

const postgresUrlSchema = z
  .string()
  .trim()
  .refine((value) => /^postgres(ql)?:\/\/.+/.test(value), {
    message: 'DATABASE_URL must use postgres:// or postgresql:// scheme',
  });

const r2Setting = (schema: z.ZodString) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema.optional(),
  );

const r2Keys = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
] as const;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),

    POSTGRES_HOST: z.string().trim().min(1),
    POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
    POSTGRES_USER: z.string().trim().min(1),
    POSTGRES_PASSWORD: z.string().min(1),
    POSTGRES_DB: z.string().trim().min(1),
    POSTGRES_SYNCHRONIZE: booleanFalseSchema,
    DATABASE_URL: postgresUrlSchema.optional(),

    DB_POOL_MIN: z.coerce.number().int().min(0).default(2),
    DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
    DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(100).default(5000),
    DB_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),

    REDIS_HOST: z.string().trim().min(1).optional(),
    REDIS_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    REDIS_URL: z.string().trim().min(1).optional(),

    JWT_ACCESS_SECRET: z.string().min(32),
    GOOGLE_CLIENT_ID: r2Setting(z.string().trim().endsWith('.apps.googleusercontent.com')),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_ACCESS_TTL: z.string().regex(ttlPattern).default('15m'),
    JWT_REFRESH_TTL: z.string().regex(ttlPattern).default('7d'),

    ALERT_API_KEY: z.string().min(32),
    CORS_ORIGIN: httpUrlListSchema,
    UPLOAD_DIR: z.string().trim().min(1).default('uploads'),
    R2_ACCOUNT_ID: r2Setting(
      z
        .string()
        .trim()
        .regex(/^[a-f0-9]{32}$/i),
    ),
    R2_ACCESS_KEY_ID: r2Setting(z.string().trim().min(1)),
    R2_SECRET_ACCESS_KEY: r2Setting(z.string().trim().min(1)),
    R2_BUCKET_NAME: r2Setting(
      z
        .string()
        .trim()
        .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
    ),
    SLA_CHECK_INTERVAL_SECONDS: z.coerce.number().int().min(1).default(30),
    PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
    SMTP_HOST: r2Setting(z.string().trim().min(1)),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_USER: r2Setting(z.string().trim().min(1)),
    SMTP_PASSWORD: r2Setting(z.string().min(1)),
    SMTP_FROM: r2Setting(z.string().email()),

    TOMTOM_API_KEY: r2Setting(z.string().trim().min(1)),
    TOMTOM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(8000),

    THROTTLE_TTL_MS: z.coerce.number().int().min(1000).default(60000),
    THROTTLE_LIMIT: z.coerce.number().int().min(1).default(100),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).optional(),
  })
  .superRefine((data, ctx) => {
    const smtpKeys = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM'] as const;
    if (smtpKeys.some((key) => data[key] !== undefined)) {
      for (const key of smtpKeys)
        if (!data[key]) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: 'Required when SMTP is configured',
          });
        }
    }
    const appUrl = new URL(data.PUBLIC_APP_URL);
    if (
      !['http:', 'https:'].includes(appUrl.protocol) ||
      appUrl.username ||
      appUrl.password ||
      appUrl.pathname !== '/' ||
      appUrl.search ||
      appUrl.hash ||
      (data.NODE_ENV === 'production' && data.SMTP_HOST && appUrl.protocol !== 'https:')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['PUBLIC_APP_URL'],
        message: 'Use a trusted HTTP(S) origin; HTTPS required in production',
      });
    }
    if (r2Keys.some((key) => data[key] !== undefined)) {
      for (const key of r2Keys) {
        if (data[key] === undefined) {
          ctx.addIssue({ code: 'custom', path: [key], message: 'Required when R2 is configured' });
        }
      }
    }
    if (data.JWT_REFRESH_SECRET === data.JWT_ACCESS_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET',
      });
    }
    if (data.DB_POOL_MIN > data.DB_POOL_MAX) {
      ctx.addIssue({
        code: 'custom',
        path: ['DB_POOL_MIN'],
        message: 'DB_POOL_MIN cannot exceed DB_POOL_MAX',
      });
    }
  });

export type Environment = z.infer<typeof envSchema>;

export function validate(config: Record<string, unknown>): Environment {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Environment validation failed: ${details}`);
  }
  return parsed.data;
}
