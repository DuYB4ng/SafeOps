import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { v7 as uuidv7 } from 'uuid';
import { LogAction, LogActorType } from '../../common/enums';
import { IncidentLog } from './entities/incident-log.entity';

export interface RecordIncidentLog {
  incidentId: string;
  actorId: string | null;
  action: LogAction;
  fromValue?: string | null;
  toValue?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class IncidentLogsService {
  constructor(private readonly db: DataSource) {}

  async record(manager: EntityManager, input: RecordIncidentLog): Promise<void> {
    if (!manager.queryRunner?.isTransactionActive) {
      throw new Error('Incident audit requires the caller active transaction');
    }
    const logs = manager.getRepository(IncidentLog);
    // INSERT only: never save an externally supplied id (which could update an old log).
    await logs.insert({
      id: uuidv7(),
      incidentId: input.incidentId,
      actorId: input.actorId,
      action: input.action,
      actorType: input.actorId ? LogActorType.USER : LogActorType.SYSTEM,
      fromValue: input.fromValue ?? null,
      toValue: input.toValue ?? null,
      reason: input.reason ?? null,
      // TypeORM's recursive partial type cannot represent an arbitrary JSONB object.
      metadata: (input.metadata ?? null) as QueryDeepPartialEntity<IncidentLog>['metadata'],
    });
  }

  // Caller must authorize Incident scope before invoking this internal reader.
  async timeline(incidentId: string) {
    const logs = await this.db.getRepository(IncidentLog).find({
      where: { incidentId },
      relations: { actor: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    return logs.map((log) => ({
      id: log.id,
      incidentId: log.incidentId,
      actorType: log.actorType,
      actor: log.actor ? { id: log.actor.id, fullName: log.actor.fullName } : null,
      action: log.action,
      fromValue: log.fromValue,
      toValue: log.toValue,
      reason: log.reason,
      metadata: log.metadata,
      createdAt: log.createdAt,
    }));
  }
}
