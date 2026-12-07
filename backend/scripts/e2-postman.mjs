/* Real AppModule + E0 migration/seed + E1 authentication, in a disposable DB. */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import console from 'node:console';
import { setTimeout, clearTimeout } from 'node:timers';

const root = join(import.meta.dirname, '..');
const runId = randomUUID().slice(0, 8);
const container = `safeops-e2-postman-${runId}`;
const local = join(root, 'postman', '.local');
const environmentFile = join(local, `E2-${runId}.postman_environment.json`);
const reportFile = join(local, `E2-${runId}.newman-report.json`);
const verify = process.argv.includes('--verify');
const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let server;
let verifier;
let created = false;
let stopped = false;
let release;
const stop = new Promise((resolve) => {
  release = resolve;
});
function onStop() {
  stopped = true;
  if (verifier) verifier.kill();
  release();
}
process.on('SIGINT', onStop);
process.on('SIGTERM', onStop);

function nodeStep(args, env, label) {
  if (stopped) throw new Error('Postman session stopped');
  const result = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${label} failed`);
}

async function main() {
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
      'POSTGRES_USER=safeops_e2',
      '-e',
      'POSTGRES_DB=safeops_e2_postman',
      '-e',
      `POSTGRES_PASSWORD=${password}`,
      'postgres:16-alpine',
    );
    created = true;
    let ready = false;
    for (let attempt = 0; attempt < 60 && !stopped; attempt++) {
      try {
        docker('exec', container, 'pg_isready', '-U', 'safeops_e2', '-d', 'safeops_e2_postman');
        ready = true;
        break;
      } catch {
        await delay(1000);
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
      PORT: '3001',
      POSTGRES_HOST: '127.0.0.1',
      POSTGRES_PORT: port,
      POSTGRES_USER: 'safeops_e2',
      POSTGRES_DB: 'safeops_e2_postman',
      POSTGRES_PASSWORD: password,
      DATABASE_URL: `postgres://safeops_e2:${password}@127.0.0.1:${port}/safeops_e2_postman`,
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
    delete env.LOG_LEVEL;
    const migrate = `const ds=require('./src/database/data-source').default;(async()=>{try{await ds.initialize();await ds.runMigrations();console.log('E0: real migrations applied to the disposable Postman DB')}finally{if(ds.isInitialized)await ds.destroy()}})().catch(()=>{console.error('Isolated migration failed');process.exitCode=1})`;
    nodeStep(['-r', 'ts-node/register', '-e', migrate], env, 'E0 migration');
    nodeStep(['-r', 'ts-node/register', 'src/database/seeds/seed.ts'], env, 'E0 demo seed');
    const bootstrap = `require('reflect-metadata');
const {NestFactory}=require('@nestjs/core');
const {AppModule}=require('./src/app.module');
const {setupApp}=require('./src/bootstrap/setup-app');
(async()=>{
  const app=await NestFactory.create(AppModule,{logger:false});
  setupApp(app);
  let closing=false;
  const close=async()=>{if(closing)return;closing=true;await app.close();if(process.connected)process.disconnect()};
  process.on('message', message=>{if(message==='stop')void close()});
  process.on('SIGINT',()=>void close());process.on('SIGTERM',()=>void close());
  process.on('disconnect',()=>void close());
  await app.listen(0,'127.0.0.1');
  process.send({baseUrl:await app.getUrl()});
})().catch(()=>{console.error('Isolated API startup failed');process.exitCode=1;if(process.connected)process.disconnect()});`;
    server = spawn(process.execPath, ['-r', 'ts-node/register', '-e', bootstrap], {
      cwd: root,
      env,
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    });
    const baseUrl = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Isolated API startup timeout')), 45000);
      server.once('message', (message) => {
        clearTimeout(timeout);
        if (message?.baseUrl) resolve(message.baseUrl);
        else reject(new Error('Invalid API readiness response'));
      });
      server.once('error', () => {
        clearTimeout(timeout);
        reject(new Error('Cannot start isolated API'));
      });
      server.once('exit', () => {
        clearTimeout(timeout);
        reject(new Error('Isolated API exited before readiness'));
      });
    });
    const environment = JSON.parse(
      readFileSync(join(root, 'postman', 'SafeOps-E2.local.postman_environment.json'), 'utf8'),
    );
    environment.id = randomUUID();
    environment.name = `SafeOps E2 isolated ${runId}`;
    environment.values.find((item) => item.key === 'baseUrl').value = baseUrl;
    mkdirSync(local, { recursive: true });
    writeFileSync(environmentFile, JSON.stringify(environment, null, 2) + '\n');
    console.log(`\nE0 -> E1 -> E2 ready: ${baseUrl}`);
    console.log(
      `Postman collection: ${join(root, 'postman', 'SafeOps-E2.postman_collection.json')}`,
    );
    console.log(`Import and select environment: ${environmentFile}`);
    console.log(
      'Only the temporary Postman database is used; project .env and Compose volumes are unchanged.',
    );
    if (verify) {
      if (!process.env.npm_execpath)
        throw new Error('Use pnpm postman:e2:verify to invoke the collection runner');
      const result = await new Promise((resolve, reject) => {
        verifier = spawn(
          process.execPath,
          [
            process.env.npm_execpath,
            'dlx',
            'newman@6.2.1',
            'run',
            join(root, 'postman', 'SafeOps-E2.postman_collection.json'),
            '--environment',
            environmentFile,
            '--bail',
            '--reporters',
            'cli,json',
            '--reporter-json-export',
            reportFile,
          ],
          { cwd: root, env: process.env, stdio: 'inherit' },
        );
        verifier.once('error', () => reject(new Error('Cannot start Newman')));
        verifier.once('exit', (code) => resolve(code));
      });
      verifier = undefined;
      if (result !== 0) throw new Error('Postman collection failed; see the local Newman report');
      console.log(`Postman/Newman report: ${reportFile}`);
    } else {
      console.log(
        'Run the entire collection in Postman (folders 00 -> 04, 1 iteration). Keep this terminal open. Ctrl+C stops this isolated API and removes its temporary DB.',
      );
      server.once('exit', () => {
        if (!stopped) {
          process.exitCode = 1;
          console.error('Isolated API stopped unexpectedly');
          release();
        }
      });
      await stop;
    }
  } catch (error) {
    if (!stopped) {
      console.error(
        error instanceof Error && !('cmd' in error)
          ? error.message
          : 'Docker unavailable or isolated setup failed',
      );
      process.exitCode = 1;
    }
  } finally {
    if (server && server.exitCode === null && server.signalCode === null) {
      await new Promise((resolve) => {
        const timeout = setTimeout(() => {
          server.kill();
          resolve();
        }, 5000);
        server.once('exit', () => {
          clearTimeout(timeout);
          resolve();
        });
        if (server.connected) server.send('stop');
        else server.kill();
      });
    }
    if (created) {
      try {
        docker('rm', '-f', container);
        console.log(`Removed only disposable Postman container ${container}`);
      } catch {
        console.error(`Could not remove test container ${container}`);
        process.exitCode = 1;
      }
    }
    process.removeListener('SIGINT', onStop);
    process.removeListener('SIGTERM', onStop);
  }
}
void main();
