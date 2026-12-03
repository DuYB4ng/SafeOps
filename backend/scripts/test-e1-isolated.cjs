/* Disposable PostgreSQL for E1 + base HTTP regression tests. Never touches dev DB. */
const { execFileSync, spawnSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { join } = require('node:path');

const root = join(__dirname, '..');
const container = `safeops-e1-test-${randomUUID().slice(0, 8)}`;
const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  let created = false;
  try {
    docker('info', '--format', '{{.ServerVersion}}');
    const password = randomBytes(24).toString('hex');
    docker(
      'run',
      '-d',
      '--rm',
      '--name',
      container,
      '-p',
      '127.0.0.1::5432',
      '--tmpfs',
      '/var/lib/postgresql/data',
      '-e',
      'POSTGRES_USER=safeops_e1',
      '-e',
      'POSTGRES_DB=safeops_e1_test',
      '-e',
      `POSTGRES_PASSWORD=${password}`,
      'postgres:16-alpine',
    );
    created = true;
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        docker('exec', container, 'pg_isready', '-U', 'safeops_e1', '-d', 'safeops_e1_test');
        ready = true;
        break;
      } catch {
        await sleep(1000);
      }
    }
    if (!ready) throw new Error('Disposable PostgreSQL readiness timeout');
    const binding = JSON.parse(
      docker('inspect', '--format', '{{json .NetworkSettings.Ports}}', container),
    );
    const port = binding['5432/tcp'][0].HostPort;
    const env = {
      ...process.env,
      NODE_ENV: 'test',
      SAFEOPS_E1_TEST_ISOLATED: '1',
      POSTGRES_HOST: '127.0.0.1',
      POSTGRES_PORT: port,
      POSTGRES_USER: 'safeops_e1',
      POSTGRES_DB: 'safeops_e1_test',
      POSTGRES_PASSWORD: password,
      DATABASE_URL: `postgres://safeops_e1:${password}@127.0.0.1:${port}/safeops_e1_test`,
      POSTGRES_SYNCHRONIZE: 'false',
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL: '7d',
      ALERT_API_KEY: randomBytes(32).toString('hex'),
      CORS_ORIGIN: 'http://localhost:3000',
      THROTTLE_LIMIT: '10000',
      THROTTLE_TTL_MS: '60000',
    };
    delete env.LOG_LEVEL; // NODE_ENV=test logger default is silent.
    const migrations = `const ds=require('./src/database/data-source').default;(async()=>{try{await ds.initialize();await ds.runMigrations();console.log('Isolated PostgreSQL: real migrations applied')}finally{if(ds.isInitialized)await ds.destroy()}})().catch(()=>{console.error('Isolated migration failed');process.exitCode=1})`;
    const migration = spawnSync(process.execPath, ['-r', 'ts-node/register', '-e', migrations], {
      cwd: root,
      env,
      stdio: 'inherit',
    });
    if (migration.status !== 0) throw new Error('Isolated migrations did not pass');
    const tests = spawnSync(
      process.execPath,
      [
        join(root, 'node_modules/jest/bin/jest.js'),
        '--config',
        'test/jest-e2e.json',
        '--runInBand',
      ],
      { cwd: root, env, stdio: 'inherit' },
    );
    if (tests.status !== 0) throw new Error('E1 isolated HTTP tests failed');
  } catch (error) {
    // Never print child-process arguments: the disposable database password is in them.
    console.error(
      error instanceof Error && !('cmd' in error)
        ? error.message
        : 'Docker is unavailable or isolated database setup failed',
    );
    process.exitCode = 1;
  } finally {
    if (created) {
      try {
        docker('rm', '-f', container);
        console.log('Removed the disposable E1 PostgreSQL container');
      } catch {
        console.error(`Could not remove test container ${container}`);
        process.exitCode = 1;
      }
    }
  }
}
void main();
