import { registerAs } from '@nestjs/config';

export default registerAs('throttler', () => ({
  ttl: Number(process.env.THROTTLE_TTL_MS ?? 60000),
  limit: Number(process.env.THROTTLE_LIMIT ?? 100),
}));
