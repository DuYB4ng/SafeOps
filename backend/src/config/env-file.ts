import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadDotenv } from 'dotenv';

const ENV_FILE_BY_NODE_ENV: Record<string, string> = {
  development: '.env.dev',
  production: '.env.prod',
  test: '.env.test',
};

export function resolveEnvFilePaths(nodeEnv = process.env.NODE_ENV ?? 'development'): string[] {
  const candidates = [ENV_FILE_BY_NODE_ENV[nodeEnv], '.env'].filter((file): file is string =>
    Boolean(file),
  );
  return [...new Set(candidates)];
}

export function loadEnvFiles(cwd = process.cwd()): void {
  for (const file of resolveEnvFilePaths()) {
    const fullPath = resolve(cwd, file);
    if (existsSync(fullPath)) {
      loadDotenv({ path: fullPath, override: false });
    }
  }
}
