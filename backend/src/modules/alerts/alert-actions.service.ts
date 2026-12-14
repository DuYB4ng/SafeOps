import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AlertStatus, LogAction } from '../../common/enums';
import {
  InvalidTransitionError,
  MissingClassificationError,
  ReasonRequiredError,
} from '../../common/errors/business.errors';
import { DomainEvents, type AlertResolvedEvent } from '../../common/events/domain-events';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { IncidentLogsService } from '../incident-logs/incident-logs.service';
import type { Incident } from '../incidents/entities/incident.entity';
import { eventIdentity, IncidentEffectsService } from '../incidents/incident-effects.service';
import { EDITABLE_INCIDENT_STATUSES } from '../incidents/incident-transitions';
import { IncidentsService } from '../incidents/incidents.service';
import { ALERT_TRANSITIONS } from './alert-transitions';
import type { ConfirmAlertDto } from './dto/resolve-alert.dto';
import { AlertAttachment } from './entities/alert-attachment.entity';
import { Alert } from './entities/alert.entity';

@Injectable()
export class AlertActionsService {
  constructor(
    private readonly db: DataSource,
    private readonly incidents: IncidentsService,
    private readonly logs: IncidentLogsService,
    private readonly effects: IncidentEffectsService,
  ) {}

  async confirm(id: string, input: ConfirmAlertDto, actor: AuthenticatedUser) {
    const transition = ALERT_TRANSITIONS.confirm;
    if ((input.latitude == null) !== (input.longitude == null)) {
      throw new BadRequestException('Provide both latitude and longitude.');
    }
    const { alert, item, event } = await this.incidents.safe(() =>
      this.db.transaction(async (manager) => {
        const alert = await this.lockNew(manager, id, transition);
        const incidentTypeId = input.incidentTypeId ?? alert.incidentTypeId;
        const priority = input.priority ?? alert.priority;
        if (!incidentTypeId || !priority) throw new MissingClassificationError();

        const evidence = await manager.findBy(AlertAttachment, { alertId: id });
        const { item, event } = await this.incidents.createFromAlert(
          manager,
          {
            title: input.title,
            description: alert.description,
            incidentTypeId,
            priority,
            latitude: input.latitude ?? alert.latitude,
            longitude: input.longitude ?? alert.longitude,
            locationDescription:
              input.locationDescription === undefined
                ? alert.locationDescription
                : input.locationDescription,
          },
          actor,
          {
            alertId: id,
            reporterId: alert.reporterId,
            attachments: evidence.map(({ filePath, originalName, fileSize, mimeType }) => ({
              filePath,
              originalName,
              fileSize,
              mimeType,
              uploadedById: alert.reporterId ?? alert.operatorId ?? actor.id,
            })),
          },
        );
        await manager.update(Alert, id, {
          incidentId: item.id,
          incidentTypeId: item.incidentTypeId,
          priority: item.priority,
          latitude: item.latitude,
          longitude: item.longitude,
          locationDescription: item.locationDescription,
          status: transition.to,
          handledAt: item.confirmedAt,
        });
        await this.recordLink(
          manager,
          alert,
          item,
          actor,
          LogAction.ALERT_CONFIRMED,
          transition.to,
        );
        return { alert, item, event };
      }),
    );
    await this.publishResolution(alert, transition.to, item.id);
    await this.effects.publish(DomainEvents.INCIDENT_CREATED, event);
    return this.linkResult(alert, item, transition.to);
  }

  async dismiss(id: string, reason?: string | null) {
    if (!reason) throw new ReasonRequiredError();
    const transition = ALERT_TRANSITIONS.dismiss;
    const { alert, result } = await this.db.transaction(async (manager) => {
      const alert = await this.lockNew(manager, id, transition);
      const handledAt = new Date();
      await manager.update(Alert, id, { status: transition.to, dismissReason: reason, handledAt });
      return {
        alert,
        result: { alertId: alert.id, status: transition.to, dismissReason: reason, handledAt },
      };
    });
    await this.publishResolution(alert, transition.to, undefined, result.handledAt.toISOString());
    return result;
  }

  async merge(id: string, targetIncidentId: string, actor: AuthenticatedUser) {
    const transition = ALERT_TRANSITIONS.merge;
    const { alert, item, event } = await this.incidents.safe(() =>
      this.db.transaction(async (manager) => {
        const item = await this.incidents.lock(manager, targetIncidentId);
        if (!EDITABLE_INCIDENT_STATUSES.some((status) => status === item.status)) {
          throw new InvalidTransitionError(item.status, transition.to);
        }
        const alert = await this.lockNew(manager, id, transition);
        await manager.update(Alert, id, {
          incidentId: item.id,
          status: transition.to,
          handledAt: new Date(),
        });
        await this.recordLink(manager, alert, item, actor, LogAction.ALERT_MERGED, transition.to);
        const event = await this.incidents.updatedEvent(manager, item, item.status, ['alerts']);
        return { alert, item, event };
      }),
    );
    await this.publishResolution(alert, transition.to, item.id);
    await this.effects.publish(DomainEvents.INCIDENT_UPDATED, event);
    return this.linkResult(alert, item, transition.to);
  }

  private async lockNew(
    manager: EntityManager,
    id: string,
    transition: { from: readonly AlertStatus[]; to: AlertStatus },
  ) {
    const alert = await manager.findOne(Alert, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!alert) throw new NotFoundException('Alert not found.');
    if (!transition.from.includes(alert.status)) {
      throw new InvalidTransitionError(alert.status, transition.to);
    }
    return alert;
  }

  private recordLink(
    manager: EntityManager,
    alert: Alert,
    incident: Incident,
    actor: AuthenticatedUser,
    action: LogAction.ALERT_CONFIRMED | LogAction.ALERT_MERGED,
    toValue: AlertStatus,
  ) {
    return this.logs.record(manager, {
      incidentId: incident.id,
      actorId: actor.id,
      action,
      fromValue: alert.status,
      toValue,
      metadata: { alertId: alert.id },
    });
  }

  private linkResult(alert: Alert, incident: Incident, status: AlertStatus) {
    return { alertId: alert.id, incidentId: incident.id, incidentCode: incident.code, status };
  }

  private publishResolution(
    alert: Alert,
    resolution: AlertResolvedEvent['resolution'],
    incidentId?: string,
    occurredAt?: string,
  ) {
    const identity = eventIdentity();
    return this.effects.publish(DomainEvents.ALERT_RESOLVED, {
      ...identity,
      occurredAt: occurredAt ?? identity.occurredAt,
      alertId: alert.id,
      resolution,
      ...(alert.reporterId ? { reporterId: alert.reporterId } : {}),
      ...(incidentId ? { incidentId } : {}),
    });
  }
}
