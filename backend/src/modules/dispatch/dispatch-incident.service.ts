import { Injectable, Module } from '@nestjs/common';
import { EntityManager, In, SelectQueryBuilder } from 'typeorm';
import { DispatchStatus } from '../../common/enums';
import { ConcurrentModificationError } from '../../common/errors/business.errors';
import { ACTIVE_DISPATCH_STATUSES } from '../incidents/derive-incident-status';
import type { Incident } from '../incidents/entities/incident.entity';
import { Dispatch } from './entities/dispatch.entity';

// Narrow adapter for E4 read scope and cancellation, not E6's public Dispatch API.
@Injectable()
export class DispatchIncidentService {
  scopeAssigned(query: SelectQueryBuilder<Incident>, unitId: string): void {
    query.andWhere(
      `EXISTS (SELECT 1 FROM dispatches scoped_dispatch
      WHERE scoped_dispatch.incident_id = incident.id AND scoped_dispatch.unit_id = :scopeUnit
      AND scoped_dispatch.deleted_at IS NULL AND scoped_dispatch.status IN (:...scopeStatuses))`,
      {
        scopeUnit: unitId,
        scopeStatuses: ACTIVE_DISPATCH_STATUSES,
      },
    );
  }

  async counts(manager: EntityManager, incidentIds: string[]): Promise<Map<string, number>> {
    if (!incidentIds.length) return new Map();
    const rows = await manager
      .getRepository(Dispatch)
      .createQueryBuilder('dispatch')
      .select('dispatch.incidentId', 'id')
      .addSelect('COUNT(*)', 'count')
      .where('dispatch.incidentId IN (:...incidentIds)', { incidentIds })
      .andWhere('dispatch.status IN (:...statuses)', { statuses: ACTIVE_DISPATCH_STATUSES })
      .groupBy('dispatch.incidentId')
      .getRawMany<{ id: string; count: string }>();
    return new Map(rows.map((row) => [row.id, Number(row.count)]));
  }

  async summaries(manager: EntityManager, incidentId: string) {
    const items = await manager.getRepository(Dispatch).find({
      where: { incidentId },
      relations: { unit: true },
      order: { assignedAt: 'ASC', id: 'ASC' },
    });
    return items.map((item) => ({
      id: item.id,
      status: item.status,
      assignedAt: item.assignedAt,
      unit: item.unit ? { id: item.unit.id, name: item.unit.name, type: item.unit.type } : null,
    }));
  }

  async activeUnitIds(manager: EntityManager, incidentId: string): Promise<string[]> {
    const rows = await manager.getRepository(Dispatch).find({
      where: { incidentId, status: In([...ACTIVE_DISPATCH_STATUSES]) },
      select: { unitId: true },
    });
    return [...new Set(rows.map((row) => row.unitId))];
  }

  lockActive(manager: EntityManager, incidentId: string): Promise<Dispatch[]> {
    return manager
      .getRepository(Dispatch)
      .createQueryBuilder('dispatch')
      .where('dispatch.incidentId = :incidentId', { incidentId })
      .andWhere('dispatch.status IN (:...statuses)', { statuses: ACTIVE_DISPATCH_STATUSES })
      .orderBy('dispatch.id', 'ASC')
      .setLock('pessimistic_write')
      .getMany();
  }

  async cancelLocked(
    manager: EntityManager,
    item: Dispatch,
    reason: string,
    at: Date,
  ): Promise<void> {
    const result = await manager.getRepository(Dispatch).update(
      { id: item.id, version: item.version },
      {
        status: DispatchStatus.CANCELLED,
        cancelReason: reason,
        cancelledAt: at,
      },
    );
    if (result.affected !== 1) throw new ConcurrentModificationError();
  }

  hasActiveForUnit(manager: EntityManager, unitId: string): Promise<boolean> {
    return manager
      .getRepository(Dispatch)
      .existsBy({ unitId, status: In([...ACTIVE_DISPATCH_STATUSES]) });
  }

  async activeUnitIdsFor(manager: EntityManager, unitIds: readonly string[]): Promise<Set<string>> {
    if (!unitIds.length) return new Set();
    const rows = await manager
      .getRepository(Dispatch)
      .createQueryBuilder('dispatch')
      .select('dispatch.unitId', 'unitId')
      .distinct(true)
      .where('dispatch.unitId IN (:...unitIds)', { unitIds: [...new Set(unitIds)] })
      .andWhere('dispatch.status IN (:...statuses)', { statuses: ACTIVE_DISPATCH_STATUSES })
      .getRawMany<{ unitId: string }>();
    return new Set(rows.map((row) => row.unitId));
  }
}

@Module({ providers: [DispatchIncidentService], exports: [DispatchIncidentService] })
export class DispatchIncidentModule {}
