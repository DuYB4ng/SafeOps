import { validate } from './env.validation';
import { databaseOptions, databaseUrl } from './database.config';

const valid = {
  POSTGRES_HOST: 'localhost',
  POSTGRES_USER: 'safeops',
  POSTGRES_PASSWORD: 'test',
  POSTGRES_DB: 'safeops',
  POSTGRES_SYNCHRONIZE: 'false',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  ALERT_API_KEY: 'c'.repeat(32),
  CORS_ORIGIN: 'http://localhost:3000',
};
describe('Environment configuration', () => {
  it('allows disabled SMTP and rejects partial SMTP or unsafe public reset origins', () => {
    expect(validate({ ...valid, SMTP_HOST: '' }).SMTP_HOST).toBeUndefined();
    expect(() => validate({ ...valid, SMTP_HOST: 'smtp.example' })).toThrow('SMTP_PASSWORD');
    const smtp = {
      SMTP_HOST: 'smtp.example',
      SMTP_USER: 'user',
      SMTP_PASSWORD: 'secret',
      SMTP_FROM: 'security@example.test',
    };
    expect(() => validate({ ...valid, ...smtp, NODE_ENV: 'production' })).toThrow('PUBLIC_APP_URL');
    expect(() =>
      validate({ ...valid, PUBLIC_APP_URL: 'https://user:secret@example.test/path' }),
    ).toThrow('PUBLIC_APP_URL');
    expect(
      validate({
        ...valid,
        ...smtp,
        NODE_ENV: 'production',
        PUBLIC_APP_URL: 'https://safeops.example',
      }).SMTP_PORT,
    ).toBe(587);
  });
  it('normalizes numbers and defaults', () => {
    expect(validate({ ...valid, PORT: '3001' })).toMatchObject({
      PORT: 3001,
      POSTGRES_PORT: 5432,
      POSTGRES_SYNCHRONIZE: false,
      JWT_ACCESS_TTL: '15m',
      SLA_CHECK_INTERVAL_SECONDS: 30,
    });
  });
  it('fails fast with missing keys', () => {
    expect(() => validate({})).toThrow('POSTGRES_HOST');
  });
  it('allows R2 to be disabled and rejects incomplete configuration', () => {
    expect(validate({ ...valid, R2_ACCOUNT_ID: '' }).R2_ACCOUNT_ID).toBeUndefined();
    expect(() => validate({ ...valid, R2_ACCOUNT_ID: 'a'.repeat(32) })).toThrow(
      'R2_SECRET_ACCESS_KEY',
    );
    expect(
      validate({
        ...valid,
        R2_ACCOUNT_ID: 'a'.repeat(32),
        R2_ACCESS_KEY_ID: 'test-key',
        R2_SECRET_ACCESS_KEY: 'test-secret',
        R2_BUCKET_NAME: 'evidence-dev',
      }).R2_BUCKET_NAME,
    ).toBe('evidence-dev');
  });
  it('rejects invalid ports, synchronize=true and duplicate secrets', () => {
    expect(() => validate({ ...valid, PORT: '65536' })).toThrow('PORT');
    expect(() => validate({ ...valid, POSTGRES_SYNCHRONIZE: 'true' })).toThrow(
      'POSTGRES_SYNCHRONIZE',
    );
    expect(() => validate({ ...valid, JWT_REFRESH_SECRET: valid.JWT_ACCESS_SECRET })).toThrow(
      'JWT_REFRESH_SECRET',
    );
  });
  it('builds a connection URL from PostgreSQL environment values', () => {
    expect(
      databaseUrl({
        host: valid.POSTGRES_HOST,
        user: valid.POSTGRES_USER,
        password: 'pass@word',
        db: valid.POSTGRES_DB,
      }),
    ).toBe('postgres://safeops:pass%40word@localhost:5432/safeops');
  });
  it('keeps schema changes disabled', () => {
    expect(
      databaseOptions(
        databaseUrl({
          host: valid.POSTGRES_HOST,
          user: valid.POSTGRES_USER,
          password: valid.POSTGRES_PASSWORD,
          db: valid.POSTGRES_DB,
        }),
      ),
    ).toMatchObject({
      synchronize: false,
      migrationsRun: false,
    });
  });
});
