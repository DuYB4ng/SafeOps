import { Injectable, Module } from '@nestjs/common';
import { EntityManager, SelectQueryBuilder } from 'typeorm';
import { AlertStatus } from '../../common/enums';
import type { Incident } from '../incidents/entities/incident.entity';
import { Alert } from './entities/alert.entity';

// Read-only E4 link projection, not the E3 Alert workflow/API.
@Injectable()
export class AlertIncidentLinksService {
  scopeOwned(query: SelectQueryBuilder<Incident>, reporterId: string): void {
    query.andWhere(
      `(incident.reporter_id = :reporterId OR EXISTS (
      SELECT 1 FROM alerts owned_alert WHERE owned_alert.incident_id = incident.id
      AND owned_alert.reporter_id = :reporterId AND owned_alert.deleted_at IS NULL
      AND owned_alert.status IN ('CONFIRMED', 'MERGED')
    ))`,
      { reporterId },
    );
  }

  async reporterIds(manager: EntityManager, incidentId: string): Promise<string[]> {
    const rows = await manager
      .getRepository(Alert)
      .createQueryBuilder('alert')
      .select('alert.reporterId', 'id')
      .distinct(true)
      .where('alert.incidentId = :incidentId', { incidentId })
      .andWhere('alert.status IN (:...statuses)', {
        statuses: [AlertStatus.CONFIRMED, AlertStatus.MERGED],
      })
      .andWhere('alert.reporterId IS NOT NULL')
      .getRawMany<{ id: string }>();
    return rows.map((row) => row.id);
  }

  async reportLinks(manager: EntityManager, incidentId: string): Promise<Map<string, string>> {
    const alerts = await manager.getRepository(Alert).find({
      where: { incidentId },
      select: { id: true, reporterId: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    const links = new Map<string, string>();
    for (const alert of alerts)
      if (alert.reporterId && !links.has(alert.reporterId))
        links.set(alert.reporterId, `/${alert.id}`);
    return links;
  }
}

@Module({ providers: [AlertIncidentLinksService], exports: [AlertIncidentLinksService] })
export class AlertIncidentLinksModule {}
