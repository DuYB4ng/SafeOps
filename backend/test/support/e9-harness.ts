import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { setupApp } from '../../src/bootstrap/setup-app';
import { databaseOptions } from '../../src/config/database.config';

// Each E9 suite has an empty, migrated database, even when other suites ran first.
// Only the disposable runner's DB is allowed to provision these child databases.
export async function createE9Harness(): Promise<{
  app: INestApplication;
  db: DataSource;
  url: string;
  close: () => Promise<void>;
}> {
  const originalUrl = process.env.DATABASE_URL;
  const originalName = process.env.POSTGRES_DB;
  if (
    process.env.NODE_ENV !== 'test' ||
    process.env.SAFEOPS_E4_TEST_ISOLATED !== '1' ||
    originalName !== 'safeops_e4_test' ||
    !originalUrl
  )
    throw new Error('E9 tests require pnpm test:e9:isolated; never use development data');
  const target = new URL(originalUrl);
  if (target.hostname !== '127.0.0.1' || target.pathname !== '/safeops_e4_test')
    throw new Error('E9 tests only accept the isolated runner database');
  const name = `safeops_e9_${randomBytes(8).toString('hex')}`;
  const admin = await new DataSource(databaseOptions(originalUrl)).initialize();
  let app: INestApplication | undefined;
  let created = false;
  async function close() {
    try {
      await app?.close();
      if (created) await admin.query(`DROP DATABASE "${name}"`);
    } finally {
      await admin.destroy();
      process.env.DATABASE_URL = originalUrl;
      process.env.POSTGRES_DB = originalName;
    }
  }
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    target.pathname = `/${name}`;
    process.env.DATABASE_URL = target.toString();
    process.env.POSTGRES_DB = name;
    const migration = await new DataSource(databaseOptions(target.toString())).initialize();
    try {
      await migration.runMigrations();
    } finally {
      await migration.destroy();
    }
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');
    // Statistics fixtures control milestone ages; E8 suites separately exercise the live cron.
    for (const job of app.get(SchedulerRegistry).getCronJobs().values()) await job.stop();
    return { app, db: app.get(DataSource), url: await app.getUrl(), close };
  } catch (error) {
    await close();
    throw error;
  }
}
