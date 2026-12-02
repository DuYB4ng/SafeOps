import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnvFiles } from '../config/env-file';
import { validate } from '../config/env.validation';
import { databaseOptions, databaseUrl } from '../config/database.config';

loadEnvFiles();

const env = validate(process.env);
const url =
  env.DATABASE_URL ??
  databaseUrl({
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    user: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    db: env.POSTGRES_DB,
  });

export default new DataSource({
  ...databaseOptions(url, {
    min: env.DB_POOL_MIN,
    max: env.DB_POOL_MAX,
    connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
  }),
  synchronize: false,
});
