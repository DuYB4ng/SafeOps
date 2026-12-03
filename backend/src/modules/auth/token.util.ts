import { createHash } from 'node:crypto';

export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function ttlSeconds(value: string): number {
  const match = /^([1-9]\d*)([smhd])$/.exec(value);
  const factors: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  const seconds = match ? Number(match[1]) * factors[match[2]] : NaN;
  if (!Number.isSafeInteger(seconds) || seconds <= 0)
    throw new Error('Invalid JWT TTL configuration');
  return seconds;
}
