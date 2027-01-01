import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  AlertSource,
  AlertStatus,
  DispatchStatus,
  IncidentStatus,
  LogAction,
  UserRole,
} from '../../common/enums';
import {
  ConcurrentModificationError,
  InvalidTransitionError,
  MissingClassificationError,
  ReasonRequiredError,
  ResolutionRequiredError,
} from '../../common/errors/business.errors';
import {
  DomainEvents,
  IncidentCreatedEvent,
  IncidentUpdatedEvent,
} from '../../common/events/domain-events';
import { workflowLogContext, type WorkflowLogContext } from '../../shared/helpers/http-log-context';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import type { Alert } from '../alerts/entities/alert.entity';
import { IncidentLogsService } from '../incident-logs/incident-logs.service';
import { IncidentTypesService } from '../incident-types/incident-types.service';
import {
  ChangeIncidentPriorityDto,
  CloseIncidentDto,
  CreateIncidentDto,
  IncidentReasonDto,
  IncidentVersionDto,
  UpdateIncidentDto,
} from './dto/incident.dto';
import { Incident } from './entities/incident.entity';
import { IncidentAttachment } from './entities/incident-attachment.entity';
import { IncidentAccessService } from './incident-access.service';
import { IncidentCodeService } from './incident-code.service';
import { eventIdentity, IncidentEffectsService } from './incident-effects.service';
import { assertIncidentTransition, EDITABLE_INCIDENT_STATUSES } from './incident-transitions';
import { IncidentsReadService } from './incidents-read.service';
import { deriveIncidentStatus } from './derive-incident-status';
import { DISPATCHABLE_INCIDENT_STATUSES } from './incident-transitions';

type IncidentChanges = Partial<
  Pick<
    Incident,
    | 'title'
    | 'description'
    | 'incidentTypeId'
    | 'latitude'
    | 'longitude'
    | 'locationDescription'
    | 'priority'
    | 'status'
    | 'confirmedAt'
    | 'confirmedById'
    | 'resolutionNote'
    | 'cancelReason'
    | 'resolvedAt'
    | 'closedAt'
    | 'cancelledAt'
    | 'firstDispatchedAt'
    | 'firstOnSceneAt'
  >
>;

@Injectable()
export class IncidentsService {
  constructor(
    private readonly db: DataSource,
    private readonly types: IncidentTypesService,
    private readonly logs: IncidentLogsService,
    private readonly codes: IncidentCodeService,
    private readonly access: IncidentAccessService,
    private readonly read: IncidentsReadService,
    private readonly effects: IncidentEffectsService,
  ) {}

  async create(input: CreateIncidentDto, actor: AuthenticatedUser) {
    this.assertOperator(actor);
    return this.safe(async () => {
      const result = await this.db.transaction(async (manager) => {
        const { item, event } = await this.createRecord(manager, input, actor);
        return { data: await this.read.detail(item.id, actor, manager), event };
      });
      await this.effects.publish(DomainEvents.INCIDENT_CREATED, result.event);
      return result.data;
    });
  }

  // E3 integration port: caller validates/locks NEW Alert, passes its own manager,
  // updates Alert/attachments and publishes the returned event ONLY after outer COMMIT.
  async createFromAlert(
    manager: EntityManager,
    input: CreateIncidentDto,
    actor: AuthenticatedUser,
    source: {
      alertId: string;
      reporterId: string | null;
      attachments?: readonly Pick<
        IncidentAttachment,
        'uploadedById' | 'filePath' | 'originalName' | 'fileSize' | 'mimeType'
      >[];
    },
  ) {
    if (actor.role !== UserRole.OPERATOR)
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Only OPERATOR confirms alerts',
      });
    const result = await this.createRecord(manager, input, actor, source);
    if (source.attachments?.length) {
      const attachments = manager.getRepository(IncidentAttachment);
      await attachments.save(
        source.attachments.map((attachment) =>
          attachments.create({
            ...attachment,
            incidentId: result.item.id,
            sourceAlertId: source.alertId,
          }),
        ),
      );
    }
    return result;
  }

  // E3 manual intake calls this only for the NEW alert it created in the caller transaction.
  createFromManualIntake(
    manager: EntityManager,
    input: CreateIncidentDto,
    actor: AuthenticatedUser,
    alert: Pick<Alert, 'id' | 'source' | 'status' | 'operatorId'>,
  ) {
    this.assertOperator(actor);
    if (alert.source !== AlertSource.OPERATOR || alert.operatorId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Manual alert must belong to the actor',
      });
    }
    if (alert.status !== AlertStatus.NEW) {
      throw new InvalidTransitionError(alert.status, AlertStatus.CONFIRMED);
    }
    return this.createRecord(manager, input, actor, { alertId: alert.id, reporterId: null });
  }

  private async createRecord(
    manager: EntityManager,
    input: CreateIncidentDto,
    actor: AuthenticatedUser,
    source?: { alertId: string; reporterId: string | null },
  ): Promise<{ item: Incident; event: IncidentCreatedEvent }> {
    if (!manager.queryRunner?.isTransactionActive)
      throw new Error('Incident creation requires the caller transaction');
    const type = await this.types.requireActive(input.incidentTypeId, manager);
    const now = new Date();
    const repository = manager.getRepository(Incident);
    const item = await repository.save(
      repository.create({
        title: input.title,
        description: input.description ?? null,
        incidentTypeId: type.id,
        priority: input.priority,
        latitude: input.latitude,
        longitude: input.longitude,
        locationDescription: input.locationDescription ?? null,
        status: source ? IncidentStatus.CONFIRMED : IncidentStatus.NEW,
        reporterId: source?.reporterId ?? null,
        createdById: actor.id,
        confirmedAt: source ? now : null,
        confirmedById: source ? actor.id : null,
        code: await this.codes.next(manager, now),
      }),
    );
    await this.logs.record(manager, {
      incidentId: item.id,
      actorId: actor.id,
      action: LogAction.STATUS_CHANGED,
      fromValue: null,
      toValue: item.status,
      metadata: source ? { source: 'ALERT', alertId: source.alertId } : { source: 'DIRECT' },
    });
    return {
      item,
      event: {
        ...eventIdentity(),
        incidentId: item.id,
        code: item.code,
        type: type.code,
        priority: item.priority,
        status: item.status,
        location: { lat: item.latitude, lng: item.longitude },
      },
    };
  }

  async update(id: string, input: UpdateIncidentDto, actor: AuthenticatedUser) {
    return this.mutate(id, input.version, actor, 'incident.update', async (manager, item) => {
      this.assertEditable(item);
      const changes: IncidentChanges = {};
      for (const field of [
        'title',
        'description',
        'incidentTypeId',
        'latitude',
        'longitude',
        'locationDescription',
      ] as const) {
        const value = input[field];
        if (value !== undefined && value !== item[field])
          Object.assign(changes, { [field]: value });
      }
      if (!Object.keys(changes).length) {
        if (
          ![
            'title',
            'description',
            'incidentTypeId',
            'latitude',
            'longitude',
            'locationDescription',
          ].some((field) => input[field as keyof UpdateIncidentDto] !== undefined)
        )
          throw new BadRequestException('At least one core field is required');
        return changes;
      }
      if (changes.incidentTypeId) await this.types.requireActive(changes.incidentTypeId, manager);
      for (const field of Object.keys(changes) as (keyof IncidentChanges)[]) {
        await this.logs.record(manager, {
          incidentId: id,
          actorId: actor.id,
          action: LogAction.FIELD_UPDATED,
          fromValue: this.value(item[field]),
          toValue: this.value(changes[field]),
          metadata: { field },
        });
      }
      return changes;
    });
  }

  async changePriority(id: string, input: ChangeIncidentPriorityDto, actor: AuthenticatedUser) {
    const reason = this.requireReason(input.reason);
    return this.mutate(
      id,
      input.version,
      actor,
      'incident.changePriority',
      async (manager, item) => {
        this.assertEditable(item);
        if (item.priority === input.priority) return {};
        await this.logs.record(manager, {
          incidentId: id,
          actorId: actor.id,
          action: LogAction.PRIORITY_CHANGED,
          fromValue: item.priority,
          toValue: input.priority,
          reason,
        });
        return { priority: input.priority };
      },
    );
  }

  async confirm(id: string, input: IncidentVersionDto, actor: AuthenticatedUser) {
    return this.mutate(id, input.version, actor, 'incident.confirm', async (manager, item) => {
      // Only TR-IN-01 is allowed here, not REOPEN through the confirm endpoint.
      if (item.status !== IncidentStatus.NEW)
        throw new InvalidTransitionError(item.status, IncidentStatus.CONFIRMED);
      assertIncidentTransition(item.status, IncidentStatus.CONFIRMED, actor.role);
      if (
        !item.incidentTypeId ||
        !item.priority ||
        !Number.isFinite(item.latitude) ||
        !Number.isFinite(item.longitude) ||
        Math.abs(item.latitude) > 90 ||
        Math.abs(item.longitude) > 180
      )
        throw new MissingClassificationError();
      await this.types.requireActive(item.incidentTypeId, manager);
      await this.statusLog(manager, item, actor, IncidentStatus.CONFIRMED);
      return { status: IncidentStatus.CONFIRMED, confirmedAt: new Date(), confirmedById: actor.id };
    });
  }

  async close(id: string, input: CloseIncidentDto, actor: AuthenticatedUser) {
    const note = input.resolutionNote?.trim();
    if (!note) throw new ResolutionRequiredError();
    return this.mutate(id, input.version, actor, 'incident.close', async (manager, item) => {
      assertIncidentTransition(item.status, IncidentStatus.CLOSED, actor.role);
      await this.statusLog(manager, item, actor, IncidentStatus.CLOSED, note);
      return { status: IncidentStatus.CLOSED, resolutionNote: note, closedAt: new Date() };
    });
  }

  async reopen(id: string, input: IncidentReasonDto, actor: AuthenticatedUser) {
    if (actor.role !== UserRole.COMMANDER)
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Only COMMANDER may reopen',
      });
    const reason = this.requireReason(input.reason);
    return this.mutate(id, input.version, actor, 'incident.reopen', async (manager, item) => {
      if (![IncidentStatus.RESOLVED, IncidentStatus.CLOSED].includes(item.status))
        throw new InvalidTransitionError(item.status, IncidentStatus.CONFIRMED);
      assertIncidentTransition(item.status, IncidentStatus.CONFIRMED, actor.role);
      await this.logs.record(manager, {
        incidentId: id,
        actorId: actor.id,
        action: LogAction.REOPENED,
        fromValue: item.status,
        toValue: IncidentStatus.CONFIRMED,
        reason,
      });
      // Keep original SLA/first timestamps and historical dispatches. Never derive on REOPEN.
      return { status: IncidentStatus.CONFIRMED, resolvedAt: null, closedAt: null };
    });
  }

  assertOperator(actor: AuthenticatedUser): void {
    if (actor.role !== UserRole.OPERATOR && actor.role !== UserRole.COMMANDER) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Incident mutation requires OPERATOR or COMMANDER',
      });
    }
  }

  requireReason(reason: string | null | undefined): string {
    if (!reason?.trim()) throw new ReasonRequiredError();
    return reason.trim();
  }

  async lock(manager: EntityManager, id: string, version?: number): Promise<Incident> {
    const item = await manager
      .getRepository(Incident)
      .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!item) throw new NotFoundException('Incident not found');
    if (version !== undefined && version !== item.version) throw new ConcurrentModificationError();
    return item;
  }

  async apply(manager: EntityManager, item: Incident, changes: IncidentChanges): Promise<Incident> {
    const result = await manager
      .getRepository(Incident)
      .update({ id: item.id, version: item.version }, changes);
    if (result.affected !== 1) throw new ConcurrentModificationError();
    return manager.getRepository(Incident).findOneByOrFail({ id: item.id });
  }

  async updatedEvent(
    manager: EntityManager,
    item: Incident,
    previous: IncidentStatus,
    changedFields: string[],
  ): Promise<IncidentUpdatedEvent> {
    return {
      ...eventIdentity(),
      incidentId: item.id,
      code: item.code,
      status: item.status,
      previousStatus: previous,
      changedFields,
      ...(await this.access.audience(manager, item)),
    };
  }

  // A5: the Dispatch producer supplies its state snapshot and caller transaction.
  async recomputeFromDispatch(
    manager: EntityManager,
    item: Incident,
    dispatches: readonly { status: DispatchStatus }[],
    at: Date,
    milestones: { assigned?: boolean; onScene?: boolean } = {},
  ): Promise<IncidentUpdatedEvent | null> {
    if (!manager.queryRunner?.isTransactionActive)
      throw new Error('Dispatch recomputation requires the caller transaction');
    if (!DISPATCHABLE_INCIDENT_STATUSES.some((status) => status === item.status)) return null;
    const status = deriveIncidentStatus(dispatches);
    const changes: IncidentChanges = {};
    if (milestones.assigned && !item.firstDispatchedAt) changes.firstDispatchedAt = at;
    if (milestones.onScene && !item.firstOnSceneAt) changes.firstOnSceneAt = at;
    if (status !== item.status) {
      changes.status = status;
      if (status === IncidentStatus.RESOLVED) changes.resolvedAt = at;
      await this.logs.record(manager, {
        incidentId: item.id,
        actorId: null,
        action: LogAction.STATUS_CHANGED,
        fromValue: item.status,
        toValue: status,
      });
    }
    const fields = Object.keys(changes);
    if (!fields.length) return null;
    const updated = await this.apply(manager, item, changes);
    return this.updatedEvent(manager, updated, item.status, fields);
  }

  async statusLog(
    manager: EntityManager,
    item: Incident,
    actor: AuthenticatedUser,
    to: IncidentStatus,
    reason?: string,
  ): Promise<void> {
    await this.logs.record(manager, {
      incidentId: item.id,
      actorId: actor.id,
      action: LogAction.STATUS_CHANGED,
      fromValue: item.status,
      toValue: to,
      reason,
    });
  }

  async safe<T>(operation: () => Promise<T>, context?: WorkflowLogContext): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      // Do not expose PostgreSQL values (e.g. descriptions/contact text) through the shared filter.
      const failure =
        error instanceof HttpException
          ? error
          : new InternalServerErrorException('Incident operation failed');
      if (context) workflowLogContext.set(failure, context);
      throw failure;
    }
  }

  private async mutate(
    id: string,
    version: number | undefined,
    actor: AuthenticatedUser,
    action: string,
    work: (manager: EntityManager, item: Incident) => Promise<IncidentChanges>,
  ) {
    const context = { action, incidentId: id };
    this.assertOperator(actor);
    const runMutation = async () => {
      const result = await this.db.transaction(async (manager) => {
        const before = await this.lock(manager, id, version);
        const changes = await work(manager, before);
        const fields = Object.keys(changes);
        const item = fields.length ? await this.apply(manager, before, changes) : before;
        return {
          data: await this.read.detail(id, actor, manager),
          event: fields.length
            ? await this.updatedEvent(manager, item, before.status, fields)
            : null,
        };
      });
      if (result.event) await this.effects.publish(DomainEvents.INCIDENT_UPDATED, result.event);
      return result.data;
    };
    return this.safe(runMutation, context);
  }

  private assertEditable(item: Incident): void {
    if (!EDITABLE_INCIDENT_STATUSES.some((status) => status === item.status))
      throw new InvalidTransitionError(item.status, 'UPDATE');
  }

  private value(value: string | number | Date | null | undefined): string | null {
    return value == null ? null : value instanceof Date ? value.toISOString() : String(value);
  }
}
