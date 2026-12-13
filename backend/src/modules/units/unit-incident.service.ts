import { Injectable, Module } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { UnitStatus } from '../../common/enums';
import { ConcurrentModificationError } from '../../common/errors/business.errors';
import { Unit } from './entities/unit.entity';

@Injectable()
export class UnitIncidentService {
  lockMany(manager: EntityManager, ids: string[]): Promise<Unit[]> {
    if (!ids.length) return Promise.resolve([]);
    return manager
      .getRepository(Unit)
      .createQueryBuilder('unit')
      .withDeleted()
      .where('unit.id IN (:...ids)', { ids: [...new Set(ids)].sort() })
      .orderBy('unit.id', 'ASC')
      .setLock('pessimistic_write')
      .getMany();
  }

  async releaseLocked(manager: EntityManager, unit: Unit): Promise<void> {
    const result = await manager
      .getRepository(Unit)
      .update({ id: unit.id, version: unit.version }, { status: UnitStatus.AVAILABLE });
    if (result.affected !== 1) throw new ConcurrentModificationError();
  }
}

@Module({ providers: [UnitIncidentService], exports: [UnitIncidentService] })
export class UnitIncidentModule {}
