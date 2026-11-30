import { registerAs } from '@nestjs/config';
import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';

export interface DatabaseUrlParams {
  host: string;
  port?: number;
  user: string;
  password: string;
  db: string;
}

export interface DatabasePoolParams {
  min?: number;
  max?: number;
  connectionTimeoutMillis?: number;
  idleTimeoutMillis?: number;
}

export function databaseUrl({ host, port = 5432, user, password, db }: DatabaseUrlParams): string {
  const encodedUser = encodeURIComponent(user);
  const encodedPassword = encodeURIComponent(password);
  return `postgres://${encodedUser}:${encodedPassword}@${host}:${port}/${db}`;
}

export function resolveDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DATABASE_URL) {
    return env.DATABASE_URL;
  }
  return databaseUrl({
    host: env.POSTGRES_HOST ?? 'localhost',
    port: env.POSTGRES_PORT ? Number(env.POSTGRES_PORT) : 5432,
    user: env.POSTGRES_USER ?? '',
    password: env.POSTGRES_PASSWORD ?? '',
    db: env.POSTGRES_DB ?? '',
  });
}

export function databaseOptions(url: string, pool: DatabasePoolParams = {}): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    namingStrategy: new SnakeNamingStrategy(),
    entities: [join(__dirname, '..', 'modules', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, '..', 'database', 'migrations', '*.{ts,js}')],
    synchronize: false,
    migrationsRun: false,
    logging: false,
    connectTimeoutMS: pool.connectionTimeoutMillis ?? 5000,
    extra: {
      min: pool.min ?? 2,
      max: pool.max ?? 10,
      connectionTimeoutMillis: pool.connectionTimeoutMillis ?? 5000,
      idleTimeoutMillis: pool.idleTimeoutMillis ?? 30000,
      statement_timeout: 5000,
      query_timeout: 5000,
    },
  };
}

export default registerAs('database', () =>
  databaseOptions(resolveDatabaseUrl(), {
    min: process.env.DB_POOL_MIN ? Number(process.env.DB_POOL_MIN) : 2,
    max: process.env.DB_POOL_MAX ? Number(process.env.DB_POOL_MAX) : 10,
    connectionTimeoutMillis: process.env.DB_CONNECTION_TIMEOUT_MS
      ? Number(process.env.DB_CONNECTION_TIMEOUT_MS)
      : 5000,
    idleTimeoutMillis: process.env.DB_IDLE_TIMEOUT_MS
      ? Number(process.env.DB_IDLE_TIMEOUT_MS)
      : 30000,
  }),
);
