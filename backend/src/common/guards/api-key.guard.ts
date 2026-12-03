import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}
  canActivate(context: ExecutionContext): boolean {
    const key = context.switchToHttp().getRequest<Request>().headers['x-api-key'];
    const expected = this.config.getOrThrow<string>('ALERT_API_KEY');
    const digest = (value: string) => createHash('sha256').update(value).digest();
    if (typeof key !== 'string' || !timingSafeEqual(digest(key), digest(expected))) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Invalid API key' });
    }
    return true;
  }
}
