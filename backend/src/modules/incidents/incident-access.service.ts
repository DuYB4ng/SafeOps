import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, SelectQueryBuilder } from 'typeorm';
import { UserRole } from '../../common/enums';
import { ForbiddenScopeError } from '../../common/errors/business.errors';
import { AlertIncidentLinksService } from '../alerts/alert-incident-links.service';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { DispatchIncidentService } from '../dispatch/dispatch-incident.service';
import { Incident } from './entities/incident.entity';

@Injectable()
export class IncidentAccessService {
  constructor(
    private readonly db: DataSource,
    private readonly alerts: AlertIncidentLinksService,
    private readonly dispatches: DispatchIncidentService,
  ) {}

  scoped(
    query: SelectQueryBuilder<Incident>,
    actor: AuthenticatedUser,
  ): SelectQueryBuilder<Incident> {
    if (actor.role === UserRole.REPORTER) this.alerts.scopeOwned(query, actor.id);
    else if (actor.role === UserRole.RESPONDER) {
      if (!actor.unitId) throw new ForbiddenScopeError();
      this.dispatches.scopeAssigned(query, actor.unitId);
    } else if (![UserRole.OPERATOR, UserRole.COMMANDER, UserRole.ADMIN].includes(actor.role)) {
      throw new ForbiddenScopeError();
    }
    return query;
  }

  async requireReadable(
    id: string,
    actor: AuthenticatedUser,
    manager = this.db.manager,
  ): Promise<Incident> {
    const query = manager
      .getRepository(Incident)
      .createQueryBuilder('incident')
      .leftJoinAndSelect('incident.incidentType', 'type')
      .leftJoinAndSelect('incident.reporter', 'reporter')
      .where('incident.id = :id', { id });
    const item = await this.scoped(query, actor).getOne();
    if (item) return item;
    if (!(await manager.getRepository(Incident).existsBy({ id })))
      throw new NotFoundException('Incident not found');
    throw new ForbiddenScopeError();
  }

  async audience(manager: EntityManager, incident: Incident) {
    const linked = await this.alerts.reporterIds(manager, incident.id);
    return {
      reporterIds: [
        ...new Set([incident.reporterId, ...linked].filter((id): id is string => !!id)),
      ],
      activeUnitIds: await this.dispatches.activeUnitIds(manager, incident.id),
    };
  }
}
