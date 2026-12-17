import { Injectable, Module } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { IncidentPriority, IncidentStatus } from '../../common/enums';
import { Incident } from './entities/incident.entity';

@Injectable()
export class IncidentSlaService {
  async claim(
    manager: EntityManager,
    cutoff: Date,
    priority: IncidentPriority,
    breachedAt: Date,
    limit: number,
  ) {
    // Lock only Incident, before touching notifications. Never acquire Dispatch/Unit in this task.
    const items = await manager
      .getRepository(Incident)
      .createQueryBuilder('incident')
      .where('incident.status = :status', { status: IncidentStatus.CONFIRMED })
      .andWhere('incident.dispatchSlaBreachedAt IS NULL')
      .andWhere('incident.firstDispatchedAt IS NULL')
      .andWhere('incident.confirmedAt < :cutoff', { cutoff })
      .andWhere('incident.priority = :priority', { priority })
      .orderBy('incident.id', 'ASC')
      .take(limit)
      .setLock('pessimistic_write')
      .setOnLocked('skip_locked')
      .getMany();
    for (const item of items)
      await manager.update(Incident, { id: item.id }, { dispatchSlaBreachedAt: breachedAt });
    return items.map((item) => ({ id: item.id, startedAt: item.confirmedAt! }));
  }
}

@Module({ providers: [IncidentSlaService], exports: [IncidentSlaService] })
export class IncidentSlaModule {}
