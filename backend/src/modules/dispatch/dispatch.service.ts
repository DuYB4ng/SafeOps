import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  DispatchStatus as D,
  IncidentStatus as I,
  LogAction,
  UnitStatus,
} from '../../common/enums';
import {
  ConcurrentModificationError,
  IncidentNotDispatchableError,
  UnitNotAvailableError,
} from '../../common/errors/business.errors';
import {
  DispatchAssignedEvent,
  DispatchUpdatedEvent,
  DomainEvents,
  UnitUpdatedEvent,
} from '../../common/events/domain-events';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { IncidentLogsService } from '../incident-logs/incident-logs.service';
import { IncidentsService } from '../incidents/incidents.service';
import { IncidentsReadService } from '../incidents/incidents-read.service';
import { DISPATCHABLE_INCIDENT_STATUSES } from '../incidents/incident-transitions';
import { ACTIVE_DISPATCH_STATUSES } from '../incidents/derive-incident-status';
import { eventIdentity, IncidentEffectsService } from '../incidents/incident-effects.service';
import { UnitIncidentService } from '../units/unit-incident.service';
import { UploadsService } from '../uploads/uploads.service';
import { UsersService } from '../users/users.service';
import { DispatchIncidentService } from './dispatch-incident.service';
import { DispatchReadService } from './dispatch-read.service';
import { assertDispatchScope, assertDispatchTransition } from './dispatch-transitions';
import {
  CreateDispatchDto,
  DispatchReasonDto,
  DispatchVersionDto,
  DoneDispatchDto,
  MyTasksQueryDto,
} from './dto/dispatch.dto';
import { Dispatch } from './entities/dispatch.entity';
import { DispatchAttachment } from './entities/dispatch-attachment.entity';
import { workflowLogContext, type WorkflowLogContext } from '../../shared/helpers/http-log-context';

@Injectable()
export class DispatchService {
  constructor(
    private readonly db: DataSource,
    private readonly incidents: IncidentsService,
    private readonly incidentRead: IncidentsReadService,
    private readonly units: UnitIncidentService,
    private readonly dispatches: DispatchIncidentService,
    private readonly logs: IncidentLogsService,
    private readonly users: UsersService,
    private readonly uploads: UploadsService,
    private readonly read: DispatchReadService,
    private readonly effects: IncidentEffectsService,
  ) {}

  detail(id: string, actor: AuthenticatedUser) {
    return this.safe(() => this.read.detail(id, actor));
  }

  myTasks(input: MyTasksQueryDto, actor: AuthenticatedUser) {
    return this.safe(() => this.read.myTasks(input, actor));
  }

  async create(input: CreateDispatchDto, actor: AuthenticatedUser) {
    this.incidents.assertOperator(actor);
    const assign = async () => {
      const result = await this.db.transaction(async (manager) => {
        const incident = await this.incidents.lock(
          manager,
          input.incidentId,
          input.incidentVersion,
        );
        this.dispatchable(incident.status);
        // A new command has no Dispatch row yet. Never insert it before locking its Unit.
        const unit = await this.units.lockForDispatch(manager, input.unitId, input.unitVersion);
        if (
          unit.status !== UnitStatus.AVAILABLE ||
          (await this.dispatches.hasActiveForUnit(manager, unit.id))
        )
          throw new UnitNotAvailableError();
        const at = new Date();
        const repository = manager.getRepository(Dispatch);
        const item = await repository.save(
          repository.create({
            incidentId: incident.id,
            unitId: unit.id,
            assignedById: actor.id,
            status: D.ASSIGNED,
            instruction: input.instruction ?? null,
            assignedAt: at,
          }),
        );
        await this.units.occupyLocked(manager, unit);
        await this.logs.record(manager, {
          incidentId: incident.id,
          actorId: actor.id,
          action: LogAction.DISPATCH_CREATED,
          fromValue: null,
          toValue: D.ASSIGNED,
          metadata: { dispatchId: item.id, unitId: unit.id, unitName: unit.name },
        });
        const incidentEvent = await this.incidents.recomputeFromDispatch(
          manager,
          incident,
          await this.states(manager, incident.id),
          at,
          { assigned: true },
        );
        const recipients =
          (await this.users.responderIdsForUnits(manager, [unit.id])).get(unit.id) ?? [];
        const context = (await this.incidentRead.dispatchSummaries(manager, [incident.id])).get(
          incident.id,
        )!;
        const assigned: DispatchAssignedEvent = {
          ...eventIdentity(),
          dispatchId: item.id,
          incidentId: incident.id,
          incidentCode: incident.code,
          unitId: unit.id,
          type: context.incidentType?.code ?? '',
          priority: incident.priority,
          location: { lat: incident.latitude, lng: incident.longitude },
          ...(item.instruction ? { instruction: item.instruction } : {}),
          recipientUserIds: recipients,
        };
        const updated = this.dispatchEvent(item, null, recipients);
        const unitEvent: UnitUpdatedEvent = {
          ...eventIdentity(),
          unitId: unit.id,
          status: UnitStatus.BUSY,
          previousStatus: unit.status,
        };
        return {
          data: await this.read.detail(item.id, actor, manager),
          assigned,
          updated,
          unitEvent,
          incidentEvent,
        };
      });
      await this.effects.publish(DomainEvents.DISPATCH_ASSIGNED, result.assigned);
      await this.effects.publish(DomainEvents.DISPATCH_UPDATED, result.updated);
      await this.effects.publish(DomainEvents.UNIT_UPDATED, result.unitEvent);
      if (result.incidentEvent)
        await this.effects.publish(DomainEvents.INCIDENT_UPDATED, result.incidentEvent);
      return result.data;
    };
    return this.safe(assign, {
      action: 'dispatch.assign',
      incidentId: input.incidentId,
      unitId: input.unitId,
    });
  }

  async change(
    id: string,
    to: D,
    input: DispatchVersionDto | DispatchReasonDto | DoneDispatchDto,
    actor: AuthenticatedUser,
  ) {
    const context: WorkflowLogContext = { action: 'dispatch.' + to.toLowerCase(), dispatchId: id };
    const changeStatus = async () => {
      // Authorize before touching storage; all conditions are rechecked under row locks below.
      const candidate = await this.read.require(id, actor);
      context.incidentId = candidate.incidentId;
      context.unitId = candidate.unitId;
      if (input.version !== undefined && candidate.version !== input.version)
        throw new ConcurrentModificationError();
      assertDispatchTransition(candidate.status, to, actor);
      const reason =
        to === D.DECLINED || to === D.CANCELLED
          ? this.incidents.requireReason((input as DispatchReasonDto).reason)
          : undefined;
      const done = input as DoneDispatchDto;
      const evidence =
        to === D.DONE
          ? await Promise.all(
              (done.attachmentIds ?? []).map((uploadId) =>
                this.uploads.describeOwned(actor.id, uploadId.toLowerCase()),
              ),
            )
          : [];
      const result = await this.db.transaction(async (manager) => {
        const incident = await this.incidents.lock(manager, candidate.incidentId);
        const repository = manager.getRepository(Dispatch);
        const item = await repository.findOne({
          where: { id: candidate.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!item) throw new NotFoundException('Dispatch not found');
        if (item.incidentId !== incident.id) throw new ConcurrentModificationError();
        assertDispatchScope(item.unitId, actor);
        if (input.version !== undefined && input.version !== item.version)
          throw new ConcurrentModificationError();
        assertDispatchTransition(item.status, to, actor);
        this.dispatchable(incident.status);
        const unit = await this.units.lockForDispatch(manager, item.unitId);
        const previous = item.status;
        const at = new Date();
        const timestamps: Partial<Dispatch> = {};
        if (to === D.ACCEPTED) timestamps.acceptedAt = at;
        if (to === D.EN_ROUTE) timestamps.enRouteAt = at;
        if (to === D.ON_SCENE) timestamps.onSceneAt = at;
        if (to === D.DONE) {
          timestamps.doneAt = at;
          timestamps.resultNote = done.resultNote ?? null;
        }
        if (to === D.DECLINED) {
          timestamps.declinedAt = at;
          timestamps.declineReason = reason!;
        }
        if (to === D.CANCELLED) {
          timestamps.cancelledAt = at;
          timestamps.cancelReason = reason!;
        }
        const change = await repository.update(
          { id: item.id, version: item.version },
          { status: to, ...timestamps },
        );
        if (change.affected !== 1) throw new ConcurrentModificationError();
        for (const file of evidence) {
          const attachments = manager.getRepository(DispatchAttachment);
          await attachments.save(
            attachments.create({
              dispatchId: item.id,
              uploadedById: actor.id,
              filePath: file.filePath,
              originalName: file.originalName,
              fileSize: file.fileSize,
              mimeType: file.mimeType,
            }),
          );
        }
        await this.logs.record(manager, {
          incidentId: incident.id,
          actorId: actor.id,
          action: LogAction.DISPATCH_STATUS_CHANGED,
          fromValue: previous,
          toValue: to,
          reason,
          metadata: { dispatchId: item.id, unitId: unit.id, attachmentCount: evidence.length },
        });
        let unitEvent: UnitUpdatedEvent | null = null;
        if (
          !ACTIVE_DISPATCH_STATUSES.some((status) => status === to) &&
          unit.status === UnitStatus.BUSY &&
          !(await this.dispatches.hasActiveForUnit(manager, unit.id))
        ) {
          await this.units.releaseLocked(manager, unit);
          unitEvent = {
            ...eventIdentity(),
            unitId: unit.id,
            status: UnitStatus.AVAILABLE,
            previousStatus: unit.status,
          };
        }
        let incidentEvent = await this.incidents.recomputeFromDispatch(
          manager,
          incident,
          await this.states(manager, incident.id),
          at,
          { onScene: to === D.ON_SCENE },
        );
        const operatorIds =
          to === D.DECLINED || incidentEvent?.status === I.RESOLVED
            ? await this.users.activeOperatorIds(manager)
            : [];
        if (incidentEvent?.status === I.RESOLVED) incidentEvent = { ...incidentEvent, operatorIds };
        const recipients =
          to === D.DECLINED
            ? operatorIds
            : ((await this.users.responderIdsForUnits(manager, [unit.id])).get(unit.id) ?? []);
        const updated = await repository.findOneByOrFail({ id: item.id });
        return {
          data: await this.read.detail(item.id, actor, manager),
          event: this.dispatchEvent(updated, previous, recipients),
          unitEvent,
          incidentEvent,
        };
      });
      await this.effects.publish(DomainEvents.DISPATCH_UPDATED, result.event);
      if (result.unitEvent) await this.effects.publish(DomainEvents.UNIT_UPDATED, result.unitEvent);
      if (result.incidentEvent)
        await this.effects.publish(DomainEvents.INCIDENT_UPDATED, result.incidentEvent);
      return result.data;
    };
    return this.safe(changeStatus, context);
  }

  private states(manager: EntityManager, incidentId: string) {
    return manager
      .getRepository(Dispatch)
      .find({ where: { incidentId }, select: { status: true } });
  }

  private dispatchable(status: I) {
    if (!DISPATCHABLE_INCIDENT_STATUSES.some((allowed) => allowed === status))
      throw new IncidentNotDispatchableError();
  }

  private dispatchEvent(
    item: Dispatch,
    previousStatus: D | null,
    recipientUserIds: string[],
  ): DispatchUpdatedEvent {
    return {
      ...eventIdentity(),
      dispatchId: item.id,
      incidentId: item.incidentId,
      unitId: item.unitId,
      status: item.status,
      previousStatus,
      recipientUserIds,
    };
  }

  private async safe<T>(operation: () => Promise<T>, context?: WorkflowLogContext): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      const failure =
        error instanceof HttpException
          ? error
          : new InternalServerErrorException('Dispatch operation failed');
      if (context) workflowLogContext.set(failure, context);
      throw failure;
    }
  }
}
