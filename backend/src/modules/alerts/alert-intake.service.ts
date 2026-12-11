import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v7 as uuid } from 'uuid';
import { AlertSource, AlertStatus } from '../../common/enums';
import { MissingClassificationError } from '../../common/errors/business.errors';
import { DomainEvents, type AlertCreatedEvent } from '../../common/events/domain-events';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { IncidentTypesService } from '../incident-types/incident-types.service';
import type { CreateAutomatedAlertDto } from './dto/create-automated-alert.dto';
import type { CreateManualAlertDto } from './dto/create-manual-alert.dto';
import { Alert } from './entities/alert.entity';

@Injectable()
export class AlertIntakeService {
  private readonly logger = new Logger(AlertIntakeService.name);

  constructor(
    @InjectRepository(Alert) private readonly alerts: Repository<Alert>,
    private readonly catalog: IncidentTypesService,
    private readonly events: EventEmitter2,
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
      if (!input.incidentTypeId || !input.priority) throw new MissingClassificationError();
      if (!input.title) throw new BadRequestException('Incident title is required.');
    }

    const incidentType = input.incidentTypeId
      ? await this.catalog.detail(input.incidentTypeId, user.role)
      : null;
    if (input.confirmImmediately) {
      throw new ServiceUnavailableException('Immediate confirmation is not available yet.');
    }

    const alert = await this.saveNew(input, AlertSource.OPERATOR, user.id, incidentType);
    return { alertId: alert.id, status: alert.status, incidentId: null, incidentCode: null };
  }

  private async saveNew(
    input: CreateAutomatedAlertDto | CreateManualAlertDto,
    source: AlertSource,
    operatorId: string | null,
    incidentType: { id: string; code: string } | null,
  ) {
    const alert = await this.alerts.save(
      this.alerts.create({
        source,
        operatorId,
        status: AlertStatus.NEW,
        incidentTypeId: incidentType?.id ?? null,
        priority: input.priority ?? null,
        description: input.description,
        latitude: input.latitude,
        longitude: input.longitude,
        locationDescription: input.locationDescription || null,
      }),
    );
    const event: AlertCreatedEvent = {
      eventId: uuid(),
      occurredAt: new Date().toISOString(),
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
    };
    await this.events
      .emitAsync(DomainEvents.ALERT_CREATED, event)
      .catch(() => this.logger.error('Failed to deliver alert.created after commit'));

    return alert;
  }
}
