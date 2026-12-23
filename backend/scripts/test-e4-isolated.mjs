// Disposable PostgreSQL 16. Never reads a development DATABASE_URL or removes dev volumes.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import console from 'node:console';
import { setTimeout } from 'node:timers';
const backend = path.resolve(import.meta.dirname, '..');
const candidate = path.join(
  process.env.LOCALAPPDATA || '',
  'Programs/DockerDesktop/resources/bin/docker.exe',
);
const docker = process.env.DOCKER_BIN || (existsSync(candidate) ? candidate : 'docker');
const name = `safeops-e4-test-${randomBytes(6).toString('hex')}`;
const password = randomBytes(24).toString('hex');
const env = {
  ...process.env,
  NODE_ENV: 'test',
  POSTGRES_HOST: '127.0.0.1',
  POSTGRES_USER: 'safeops_test',
  POSTGRES_PASSWORD: password,
  POSTGRES_DB: 'safeops_e4_test',
  POSTGRES_SYNCHRONIZE: 'false',
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  JWT_ACCESS_TTL: '15m',
  JWT_REFRESH_TTL: '7d',
  ALERT_API_KEY: randomBytes(32).toString('hex'),
  CORS_ORIGIN: 'http://localhost:3000',
  THROTTLE_LIMIT: '10000',
  THROTTLE_TTL_MS: '60000',
  SAFEOPS_E1_TEST_ISOLATED: '1',
  SAFEOPS_E4_TEST_ISOLATED: '1',
  LOG_LEVEL: 'error',
  R2_ACCOUNT_ID: '',
  R2_ACCESS_KEY_ID: '',
  R2_SECRET_ACCESS_KEY: '',
  R2_BUCKET_NAME: '',
  // Never inherit real email credentials or send recovery mail from an isolated test run.
  SMTP_HOST: '',
  SMTP_USER: '',
  SMTP_PASSWORD: '',
  SMTP_FROM: '',
  PUBLIC_APP_URL: 'http://localhost:3000',
};
function dockerRun(args, capture = true) {
  const result = spawnSync(docker, args, {
    env,
    encoding: 'utf8',
    stdio: capture ? 'pipe' : 'inherit',
  });
  if (result.status !== 0)
    throw new Error(
      `Docker ${args[0]} failed (exit ${result.status ?? 'spawn'}). Ensure Docker Engine is running.`,
    );
  return result.stdout?.trim();
}
function pnpm(command) {
  const result =
    process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', `pnpm.cmd ${command}`], {
          cwd: backend,
          env,
          stdio: 'inherit',
        })
      : spawnSync('pnpm', command.split(' '), { cwd: backend, env, stdio: 'inherit' });
  if (result.status !== 0)
    throw new Error(`pnpm command failed (exit ${result.status ?? 'spawn'}).`);
}
async function main() {
  let created = false;
  try {
    dockerRun([
      'run',
      '-d',
      '--name',
      name,
      '--label',
      'safeops.test=e4',
      '--tmpfs',
      '/var/lib/postgresql/data:rw',
      '-e',
      'POSTGRES_USER',
      '-e',
      'POSTGRES_PASSWORD',
      '-e',
      'POSTGRES_DB',
      '-p',
      '127.0.0.1::5432',
      'postgres:16-alpine',
    ]);
    created = true;
    env.POSTGRES_PORT = dockerRun([
      'inspect',
      '--format',
      '{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}',
      name,
    ]);
    env.DATABASE_URL = `postgresql://${env.POSTGRES_USER}:${password}@127.0.0.1:${env.POSTGRES_PORT}/${env.POSTGRES_DB}`;
    let ready = false;
    for (let attempt = 0; attempt < 45; attempt++) {
      const probe = spawnSync(
        docker,
        [
          'exec',
          name,
          'pg_isready',
          '-h',
          '127.0.0.1',
          '-U',
          env.POSTGRES_USER,
          '-d',
          env.POSTGRES_DB,
        ],
        { stdio: 'ignore' },
      );
      if (probe.status === 0) {
        ready = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    if (!ready) throw new Error('PostgreSQL test readiness timeout');
    console.log('Isolated PostgreSQL 16 ready; applying real migrations.');
    pnpm('migration:run');
    pnpm('exec jest --config test/jest-e2e.json --runInBand');
  } finally {
    if (created) {
      // Only the exact randomly generated container created by this invocation is removed.
      dockerRun(['rm', '-f', name]);
      console.log("Removed this run's isolated test container; development data untouched.");
    }
  }
}
main().catch((error) => {
  // Helpers above report command names/exit codes, never credentials.
  console.error(error instanceof Error ? error.message : 'Unknown isolated test error');
  console.error('Isolated E2E failed; inspect the test output above.');
  process.exitCode = 1;
});
