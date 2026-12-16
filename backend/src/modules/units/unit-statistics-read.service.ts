import { Injectable, Module } from '@nestjs/common';
import { EntityManager } from 'typeorm';

@Injectable()
export class UnitStatisticsReadService {
  async overview(manager: EntityManager) {
    const [row] = await manager.query<[{ available: string; busy: string }]>(`
      SELECT COUNT(*) FILTER (WHERE status = 'AVAILABLE') AS available,
             COUNT(*) FILTER (WHERE status = 'BUSY') AS busy
      FROM units WHERE deleted_at IS NULL`);
    return { available: Number(row.available), busy: Number(row.busy) };
  }
}

@Module({ providers: [UnitStatisticsReadService], exports: [UnitStatisticsReadService] })
export class UnitStatisticsReadModule {}
