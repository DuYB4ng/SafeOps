import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DispatchStatus, IncidentStatus, LogAction, UnitStatus } from '../../common/enums';
import {
  DomainEvents,
  DispatchUpdatedEvent,
  UnitUpdatedEvent,
} from '../../common/events/domain-events';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { DispatchIncidentService } from '../dispatch/dispatch-incident.service';
import { IncidentLogsService } from '../incident-logs/incident-logs.service';
import { IncidentReasonDto } from '../incidents/dto/incident.dto';
import { IncidentAccessService } from '../incidents/incident-access.service';
import { eventIdentity, IncidentEffectsService } from '../incidents/incident-effects.service';
import { assertIncidentTransition } from '../incidents/incident-transitions';
import { IncidentsReadService } from '../incidents/incidents-read.service';
import { IncidentsService } from '../incidents/incidents.service';
import { UnitIncidentService } from '../units/unit-incident.service';
import { UsersService } from '../users/users.service';

// Application workflow owns cross-module coordination; Incidents never imports Dispatch workflow.
@Injectable()
export class IncidentCancellationService {
  constructor(
    private readonly db: DataSource,
    private readonly incidents: IncidentsService,
    private readonly read: IncidentsReadService,
    private readonly access: IncidentAccessService,
    private readonly dispatches: DispatchIncidentService,
    private readonly units: UnitIncidentService,
    private readonly users: UsersService,
    private readonly logs: IncidentLogsService,
    private readonly effects: IncidentEffectsService,
  ) {}

  async cancel(id: string, input: IncidentReasonDto, actor: AuthenticatedUser) {
    const context = { action: 'incident.cancel', incidentId: id };
    this.incidents.assertOperator(actor);
    const reason = this.incidents.requireReason(input.reason);
    const cancelIncident = async () => {
      const result = await this.db.transaction(async (manager) => {
        // All Incident locks first, then all Dispatch locks, then all Unit locks. Deterministic id order.
        const incident = await this.incidents.lock(manager, id, input.version);
        assertIncidentTransition(incident.status, IncidentStatus.CANCELLED, actor.role);
        const audience = await this.access.audience(manager, incident);
        const dispatches = await this.dispatches.lockActive(manager, id);
        const units = await this.units.lockMany(
          manager,
          dispatches.map((item) => item.unitId),
        );
        const recipients = await this.users.responderIdsForUnits(
          manager,
          units.map((unit) => unit.id),
        );
        const at = new Date();
        const dispatchEvents: DispatchUpdatedEvent[] = [];
        const unitEvents: UnitUpdatedEvent[] = [];
        for (const item of dispatches) {
          await this.dispatches.cancelLocked(manager, item, reason, at);
          await this.logs.record(manager, {
            incidentId: id,
            actorId: actor.id,
            action: LogAction.DISPATCH_STATUS_CHANGED,
            fromValue: item.status,
            toValue: DispatchStatus.CANCELLED,
            reason,
            metadata: { dispatchId: item.id, unitId: item.unitId },
          });
          dispatchEvents.push({
            ...eventIdentity(),
            dispatchId: item.id,
            incidentId: id,
            unitId: item.unitId,
            status: DispatchStatus.CANCELLED,
            previousStatus: item.status,
            recipientUserIds: recipients.get(item.unitId) ?? [],
          });
        }
        for (const unit of units) {
          if (
            !(await this.dispatches.hasActiveForUnit(manager, unit.id)) &&
            unit.status === UnitStatus.BUSY
          ) {
            await this.units.releaseLocked(manager, unit);
            unitEvents.push({
              ...eventIdentity(),
              unitId: unit.id,
              status: UnitStatus.AVAILABLE,
              previousStatus: unit.status,
            });
          }
        }
        const updated = await this.incidents.apply(manager, incident, {
          status: IncidentStatus.CANCELLED,
          cancelReason: reason,
          cancelledAt: at,
        });
        await this.incidents.statusLog(manager, incident, actor, IncidentStatus.CANCELLED, reason);
        const event = {
          ...(await this.incidents.updatedEvent(manager, updated, incident.status, [
            'status',
            'cancelReason',
            'cancelledAt',
          ])),
          ...audience,
        }; // Include formerly active units so they receive cancellation even after release.
        return {
          data: await this.read.detail(id, actor, manager),
          event,
          dispatchEvents,
          unitEvents,
        };
      });
      await this.effects.publish(DomainEvents.INCIDENT_UPDATED, result.event);
      for (const event of result.dispatchEvents)
        await this.effects.publish(DomainEvents.DISPATCH_UPDATED, event);
      for (const event of result.unitEvents)
        await this.effects.publish(DomainEvents.UNIT_UPDATED, event);
      return result.data;
    };
    return this.incidents.safe(cancelIncident, context);
  }
}
