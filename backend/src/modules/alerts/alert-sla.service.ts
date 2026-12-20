import { Injectable, Module } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { AlertStatus, IncidentPriority } from '../../common/enums';
import { Alert } from './entities/alert.entity';

@Injectable()
export class AlertSlaService {
  async claim(
    manager: EntityManager,
    cutoff: Date,
    priority: IncidentPriority,
    breachedAt: Date,
    limit: number,
  ) {
    const items = await manager
      .getRepository(Alert)
      .createQueryBuilder('alert')
      .where('alert.status = :status', { status: AlertStatus.NEW })
      .andWhere('alert.confirmSlaBreachedAt IS NULL')
      .andWhere('alert.receivedAt < :cutoff', { cutoff })
      .andWhere('COALESCE(alert.priority, :fallback) = :priority', {
        fallback: IncidentPriority.MEDIUM,
        priority,
      })
      .orderBy('alert.id', 'ASC')
      .take(limit)
      .setLock('pessimistic_write')
      .setOnLocked('skip_locked')
      .getMany();
    for (const item of items)
      await manager.update(Alert, { id: item.id }, { confirmSlaBreachedAt: breachedAt });
    return items.map((item) => ({ id: item.id, startedAt: item.receivedAt }));
  }
}

@Module({ providers: [AlertSlaService], exports: [AlertSlaService] })
export class AlertSlaModule {}
