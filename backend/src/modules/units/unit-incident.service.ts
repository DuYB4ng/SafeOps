import { Injectable, Module, NotFoundException } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { UnitStatus } from '../../common/enums';
import {
  ConcurrentModificationError,
  UnitNotAvailableError,
} from '../../common/errors/business.errors';
import { Unit } from './entities/unit.entity';

@Injectable()
export class UnitIncidentService {
  // E6 calls after locking its Incident and any existing Dispatch.
  async lockForDispatch(manager: EntityManager, id: string, version?: number): Promise<Unit> {
    const unit = await manager.getRepository(Unit).findOne({
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!unit) throw new NotFoundException('Unit not found');
    if (version !== undefined && unit.version !== version) throw new ConcurrentModificationError();
    return unit;
  }

  async occupyLocked(manager: EntityManager, unit: Unit): Promise<void> {
    if (unit.status !== UnitStatus.AVAILABLE) throw new UnitNotAvailableError();
    const result = await manager
      .getRepository(Unit)
      .update(
        { id: unit.id, version: unit.version, status: UnitStatus.AVAILABLE },
        { status: UnitStatus.BUSY },
      );
    if (result.affected !== 1) throw new ConcurrentModificationError();
  }

  // Caller has already authorized access to the corresponding Dispatches.
  async dispatchSummaries(manager: EntityManager, ids: string[]) {
    if (!ids.length) return new Map<string, Pick<Unit, 'id' | 'name' | 'type' | 'status'>>();
    const units = await manager.getRepository(Unit).find({
      where: { id: In([...new Set(ids)]) },
      select: { id: true, name: true, type: true, status: true },
    });
    return new Map(
      units.map((unit) => [
        unit.id,
        {
          id: unit.id,
          name: unit.name,
          type: unit.type,
          status: unit.status,
        },
      ]),
    );
  }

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
