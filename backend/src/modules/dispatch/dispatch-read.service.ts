import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { UserRole } from '../../common/enums';
import { ForbiddenScopeError } from '../../common/errors/business.errors';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { IncidentsReadService } from '../incidents/incidents-read.service';
import { UnitIncidentService } from '../units/unit-incident.service';
import { MyTasksQueryDto } from './dto/dispatch.dto';
import { Dispatch } from './entities/dispatch.entity';
import { DispatchAttachment } from './entities/dispatch-attachment.entity';
import { allowedDispatchActions, assertDispatchScope } from './dispatch-transitions';

@Injectable()
export class DispatchReadService {
  constructor(
    private readonly db: DataSource,
    private readonly incidents: IncidentsReadService,
    private readonly units: UnitIncidentService,
  ) {}

  async require(
    id: string,
    actor: AuthenticatedUser,
    manager = this.db.manager,
  ): Promise<Dispatch> {
    const item = await manager.getRepository(Dispatch).findOneBy({ id });
    if (!item) throw new NotFoundException('Dispatch not found');
    assertDispatchScope(item.unitId, actor);
    return item;
  }

  async detail(id: string, actor: AuthenticatedUser, manager = this.db.manager) {
    const item = await this.require(id, actor, manager);
    return (await this.present([item], actor, manager))[0];
  }

  async myTasks(input: MyTasksQueryDto, actor: AuthenticatedUser) {
    if (actor.role !== UserRole.RESPONDER)
      throw new ForbiddenException({ code: 'FORBIDDEN_ROLE', message: 'Only RESPONDER has tasks' });
    if (!actor.unitId) throw new ForbiddenScopeError();
    const [items, total] = await this.db.getRepository(Dispatch).findAndCount({
      where: { unitId: actor.unitId, ...(input.status ? { status: input.status } : {}) },
      order: { assignedAt: 'DESC', id: 'DESC' },
      skip: (input.page - 1) * input.limit,
      take: input.limit,
    });
    return {
      data: await this.present(items, actor, this.db.manager),
      meta: {
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.ceil(total / input.limit),
      },
    };
  }

  private async present(items: Dispatch[], actor: AuthenticatedUser, manager: EntityManager) {
    // A transaction manager owns one pg client; queue its queries sequentially.
    const incidents = await this.incidents.dispatchSummaries(
      manager,
      items.map((item) => item.incidentId),
    );
    const units = await this.units.dispatchSummaries(
      manager,
      items.map((item) => item.unitId),
    );
    const attachments = items.length
      ? await manager.getRepository(DispatchAttachment).find({
          where: { dispatchId: In(items.map((item) => item.id)) },
          order: { createdAt: 'ASC', id: 'ASC' },
        })
      : [];
    return items.map((item) => ({
      id: item.id,
      incidentId: item.incidentId,
      unitId: item.unitId,
      status: item.status,
      instruction: item.instruction,
      resultNote: item.resultNote,
      declineReason: item.declineReason,
      cancelReason: item.cancelReason,
      assignedAt: item.assignedAt,
      acceptedAt: item.acceptedAt,
      enRouteAt: item.enRouteAt,
      onSceneAt: item.onSceneAt,
      doneAt: item.doneAt,
      declinedAt: item.declinedAt,
      cancelledAt: item.cancelledAt,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      version: item.version,
      incident: incidents.get(item.incidentId) ?? null,
      unit: units.get(item.unitId) ?? null,
      allowedActions: allowedDispatchActions(item, actor),
      attachments: attachments
        .filter((file) => file.dispatchId === item.id)
        .map((file) => ({
          id: file.id,
          filePath: file.filePath,
          originalName: file.originalName,
          fileSize: file.fileSize,
          mimeType: file.mimeType,
        })),
    }));
  }
}
