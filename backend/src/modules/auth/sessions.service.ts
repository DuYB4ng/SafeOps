import { Injectable, Module } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { RefreshToken } from './entities/refresh-token.entity';

@Injectable()
export class SessionsService {
  async revokeAll(userId: string, manager: EntityManager): Promise<void> {
    await manager.update(RefreshToken, { userId, isRevoked: false }, { isRevoked: true });
  }
}

@Module({ providers: [SessionsService], exports: [SessionsService] })
export class SessionsModule {}
