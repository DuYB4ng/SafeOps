import { randomInt } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { config } from 'dotenv';
import { resolveEnvFilePaths } from '../src/config/env-file';

const types = ['SECURITY', 'FIRE', 'MEDICAL', 'INFRASTRUCTURE', 'OTHER'] as const;
const priorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

export interface SimulationOptions {
  baseUrl: string;
  count: number;
  intervalMs: number;
  mode: 'sequential' | 'random';
}

export function parseSimulationOptions(args: readonly string[]): SimulationOptions {
  const values = new Map<string, string>();
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1];
    if (
      !['--base-url', '--count', '--interval-ms', '--mode'].includes(key) ||
      value === undefined ||
      values.has(key)
    )
      throw new Error('Invalid simulator arguments');
    values.set(key, value);
  }
  const baseUrl = values.get('--base-url') ?? 'http://localhost:3001';
  const target = new URL(baseUrl);
  if (
    !['http:', 'https:'].includes(target.protocol) ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    !['', '/'].includes(target.pathname)
  )
    throw new Error('base-url must be an HTTP(S) origin without credentials or a path');
  function integer(key: string, fallback: number, min: number, max: number) {
    const value = values.get(key) ?? String(fallback);
    if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)
      throw new Error('Invalid simulator numeric option');
    return Number(value);
  }
  const mode = values.get('--mode') ?? 'sequential';
  if (mode !== 'sequential' && mode !== 'random') throw new Error('Invalid simulator mode');
  return {
    baseUrl: target.origin,
    count: integer('--count', 10, 1, 1000),
    intervalMs: integer('--interval-ms', 1000, 100, 60000),
    mode,
  };
}

export async function simulateAlerts(
  options: SimulationOptions,
  apiKey: string,
  signal?: AbortSignal,
  report: (message: string) => void = console.log,
): Promise<number> {
  if (apiKey.length < 32) throw new Error('ALERT_API_KEY is missing or invalid');
  let sent = 0;
  for (let i = 0; i < options.count; i++) {
    signal?.throwIfAborted();
    const index = options.mode === 'random' ? randomInt(types.length) : i % types.length;
    const body = {
      description: `[SIMULATION] ${types[index]} alert ${i + 1}`,
      incidentTypeCode: types[index],
      priority:
        priorities[
          options.mode === 'random' ? randomInt(priorities.length) : i % priorities.length
        ],
      latitude: Number(
        (10.7625 + (options.mode === 'random' ? randomInt(-100, 101) : i % 100) / 10000).toFixed(7),
      ),
      longitude: Number(
        (106.66 + (options.mode === 'random' ? randomInt(-100, 101) : i % 100) / 10000).toFixed(7),
      ),
      locationDescription: 'SafeOps simulator — synthetic demo location',
    };
    let response: Response;
    try {
      response = await fetch(`${options.baseUrl}/api/v1/alerts/automated`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
        body: JSON.stringify(body),
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
          : AbortSignal.timeout(10000),
        redirect: 'error',
      });
    } catch {
      throw new Error('Simulator request aborted or backend unavailable');
    }
    // No retries: retrying a POST could duplicate an alert that was already committed.
    if (response.status !== 201) {
      await response.body?.cancel();
      throw new Error(`Simulator stopped at request ${i + 1}: HTTP ${response.status}`);
    }
    await response.body?.cancel();
    sent++;
    report(`[${sent}/${options.count}] HTTP 201`);
    if (sent < options.count) await delay(options.intervalMs, undefined, { signal });
  }
  return sent;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    console.log(
      'pnpm simulate [--base-url http://localhost:3001] [--count 1..1000] [--interval-ms 100..60000] [--mode sequential|random]',
    );
    console.log(
      'Uses ALERT_API_KEY from environment or backend env files. Writes synthetic alerts; use a demo/test backend.',
    );
    return;
  }
  const options = parseSimulationOptions(args);
  config({ path: resolveEnvFilePaths(), quiet: true });
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once('SIGINT', cancel);
  try {
    const sent = await simulateAlerts(options, process.env.ALERT_API_KEY ?? '', controller.signal);
    console.log(`Simulation complete: ${sent} alerts created.`);
  } finally {
    process.removeListener('SIGINT', cancel);
  }
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    // Only our controlled errors are printed; never stringify env, HTTP bodies or credentials.
    console.error(
      error instanceof Error && !error.message.includes('URL')
        ? error.message
        : 'Invalid simulator configuration',
    );
    process.exitCode = 1;
  });
}
