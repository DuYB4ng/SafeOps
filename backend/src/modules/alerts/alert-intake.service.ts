import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AlertSource, AlertStatus, LogAction } from '../../common/enums';
import { MissingClassificationError } from '../../common/errors/business.errors';
import { DomainEvents } from '../../common/events/domain-events';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { IncidentLogsService } from '../incident-logs/incident-logs.service';
import { IncidentTypesService } from '../incident-types/incident-types.service';
import { eventIdentity, IncidentEffectsService } from '../incidents/incident-effects.service';
import { IncidentsService } from '../incidents/incidents.service';
import type { CreateAutomatedAlertDto } from './dto/create-automated-alert.dto';
import type { CreateManualAlertDto } from './dto/create-manual-alert.dto';
import { Alert } from './entities/alert.entity';

@Injectable()
export class AlertIntakeService {
  constructor(
    @InjectRepository(Alert) private readonly alerts: Repository<Alert>,
    private readonly db: DataSource,
    private readonly catalog: IncidentTypesService,
    private readonly incidents: IncidentsService,
    private readonly logs: IncidentLogsService,
    private readonly effects: IncidentEffectsService,
  ) {}

  async createAutomated(input: CreateAutomatedAlertDto) {
    const incidentType = input.incidentTypeCode
      ? await this.catalog.findActiveByCode(input.incidentTypeCode)
      : null;
    const alert = await this.saveNew(input, AlertSource.AUTOMATED, null, incidentType ?? null);
    return {
      id: alert.id,
      source: alert.source,
      status: alert.status,
      receivedAt: alert.receivedAt,
    };
  }

  async createManual(user: AuthenticatedUser, input: CreateManualAlertDto) {
    if (input.confirmImmediately) {
      return this.createAndConfirmManual(user, input);
    }

    const incidentType = input.incidentTypeId
      ? await this.catalog.detail(input.incidentTypeId, user.role)
      : null;
    const alert = await this.saveNew(input, AlertSource.OPERATOR, user.id, incidentType);
    return { alertId: alert.id, status: alert.status, incidentId: null, incidentCode: null };
  }

  private async createAndConfirmManual(actor: AuthenticatedUser, input: CreateManualAlertDto) {
    const { incidentTypeId, priority, title } = input;
    if (!incidentTypeId || !priority) throw new MissingClassificationError();
    if (!title) throw new BadRequestException('Incident title is required.');

    const { alert, item, event } = await this.incidents.safe(() =>
      this.db.transaction(async (manager) => {
        const type = await this.catalog
          .requireActive(incidentTypeId, manager)
          .catch((error: unknown) => {
            if (error instanceof MissingClassificationError)
              throw new NotFoundException('Incident type not found.');
            throw error;
          });
        const alert = await manager.save(
          this.newAlertRecord(input, AlertSource.OPERATOR, actor.id, type.id),
        );
        const { item, event } = await this.incidents.createFromManualIntake(
          manager,
          {
            title,
            incidentTypeId,
            priority,
            description: alert.description,
            latitude: alert.latitude,
            longitude: alert.longitude,
            locationDescription: alert.locationDescription,
          },
          actor,
          alert,
        );
        await manager.update(Alert, alert.id, {
          status: AlertStatus.CONFIRMED,
          incidentId: item.id,
          handledAt: item.confirmedAt,
        });
        await this.logs.record(manager, {
          incidentId: item.id,
          actorId: actor.id,
          action: LogAction.ALERT_CONFIRMED,
          fromValue: AlertStatus.NEW,
          toValue: AlertStatus.CONFIRMED,
          metadata: {
            alertId: alert.id,
            transitions: [
              { from: null, to: AlertStatus.NEW, occurredAt: alert.receivedAt.toISOString() },
              { from: AlertStatus.NEW, to: AlertStatus.CONFIRMED, occurredAt: event.occurredAt },
            ],
          },
        });
        return { alert, item, event };
      }),
    );
    await this.effects.publish(DomainEvents.ALERT_RESOLVED, {
      ...eventIdentity(),
      alertId: alert.id,
      incidentId: item.id,
      resolution: AlertStatus.CONFIRMED,
    });
    await this.effects.publish(DomainEvents.INCIDENT_CREATED, event);
    return {
      alertId: alert.id,
      status: AlertStatus.CONFIRMED,
      incidentId: item.id,
      incidentCode: item.code,
    };
  }

  private async saveNew(
    input: CreateAutomatedAlertDto | CreateManualAlertDto,
    source: AlertSource,
    operatorId: string | null,
    incidentType: { id: string; code: string } | null,
  ) {
    const alert = await this.alerts.save(
      this.newAlertRecord(input, source, operatorId, incidentType?.id ?? null),
    );
    await this.effects.publish(DomainEvents.ALERT_CREATED, {
      ...eventIdentity(),
      alertId: alert.id,
      source: alert.source,
      type: incidentType?.code,
      priority: alert.priority ?? undefined,
      location: { lat: alert.latitude, lng: alert.longitude },
      summary:
        source === AlertSource.AUTOMATED
          ? 'Có cảnh báo mới từ nguồn tự động'
          : 'Có cảnh báo nhập tay mới',
      receivedAt: alert.receivedAt.toISOString(),
    });

    return alert;
  }

  private newAlertRecord(
    input: CreateAutomatedAlertDto | CreateManualAlertDto,
    source: AlertSource,
    operatorId: string | null,
    incidentTypeId: string | null,
  ) {
    return this.alerts.create({
      source,
      operatorId,
      incidentTypeId,
      status: AlertStatus.NEW,
      priority: input.priority ?? null,
      description: input.description,
      latitude: input.latitude,
      longitude: input.longitude,
      locationDescription: input.locationDescription || null,
    });
  }
}
