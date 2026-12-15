import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { UserRole } from '../../common/enums';
import type { BoundingBox } from '../../common/utils/geo.util';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { DispatchIncidentService } from '../dispatch/dispatch-incident.service';
import { IncidentLogsService } from '../incident-logs/incident-logs.service';
import { IncidentQueryDto } from './dto/incident.dto';
import { IncidentAttachment } from './entities/incident-attachment.entity';
import { Incident } from './entities/incident.entity';
import { IncidentAccessService } from './incident-access.service';
import { allowedIncidentActions, EDITABLE_INCIDENT_STATUSES } from './incident-transitions';

@Injectable()
export class IncidentsReadService {
  constructor(
    private readonly db: DataSource,
    private readonly access: IncidentAccessService,
    private readonly dispatches: DispatchIncidentService,
    private readonly logs: IncidentLogsService,
  ) {}

  async list(input: IncidentQueryDto, actor: AuthenticatedUser) {
    if (input.startDate && input.endDate && new Date(input.startDate) > new Date(input.endDate)) {
      throw new BadRequestException('startDate must not exceed endDate');
    }
    const query = this.access.scoped(
      this.db
        .getRepository(Incident)
        .createQueryBuilder('incident')
        .leftJoinAndSelect('incident.incidentType', 'type'),
      actor,
    );
    if (input.status) query.andWhere('incident.status = :status', { status: input.status });
    if (input.priority)
      query.andWhere('incident.priority = :priority', { priority: input.priority });
    if (input.typeId) query.andWhere('incident.incidentTypeId = :typeId', { typeId: input.typeId });
    if (input.startDate)
      query.andWhere('incident.createdAt >= :startDate', { startDate: new Date(input.startDate) });
    if (input.endDate)
      query.andWhere('incident.createdAt <= :endDate', { endDate: new Date(input.endDate) });
    if (input.search) {
      const search = `%${input.search.replace(/[\\%_]/g, '\\$&')}%`;
      query.andWhere('(incident.code ILIKE :search OR incident.title ILIKE :search)', { search });
    }
    const [items, total] = await query
      .orderBy('incident.createdAt', 'DESC')
      .addOrderBy('incident.id', 'DESC')
      .skip((input.page - 1) * input.limit)
      .take(input.limit)
      .getManyAndCount();
    const counts = await this.dispatches.counts(
      this.db.manager,
      items.map((item) => item.id),
    );
    return {
      data: items.map((item) => ({
        ...this.summary(item),
        activeDispatchesCount: counts.get(item.id) ?? 0,
        dispatchSlaBreachedAt: item.dispatchSlaBreachedAt,
      })),
      meta: {
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.ceil(total / input.limit),
      },
    };
  }

  async detail(id: string, actor: AuthenticatedUser, manager = this.db.manager) {
    const item = await this.access.requireReadable(id, actor, manager);
    const dispatches = await this.dispatches.summaries(manager, id);
    const attachments = await manager
      .getRepository(IncidentAttachment)
      .find({ where: { incidentId: id }, order: { createdAt: 'ASC', id: 'ASC' } });
    const showPhone = actor.role === UserRole.OPERATOR || actor.role === UserRole.COMMANDER;
    return {
      ...this.summary(item),
      description: item.description,
      reporter: item.reporter
        ? {
            id: item.reporter.id,
            fullName: item.reporter.fullName,
            phone: showPhone ? item.reporter.phone : null,
          }
        : null,
      dispatches,
      attachments: attachments.map((file) => ({
        id: file.id,
        filePath: file.filePath,
        originalName: file.originalName,
        fileSize: file.fileSize,
        mimeType: file.mimeType,
      })),
      resolutionNote: item.resolutionNote,
      cancelReason: item.cancelReason,
      confirmedAt: item.confirmedAt,
      firstDispatchedAt: item.firstDispatchedAt,
      firstOnSceneAt: item.firstOnSceneAt,
      resolvedAt: item.resolvedAt,
      closedAt: item.closedAt,
      cancelledAt: item.cancelledAt,
      dispatchSlaBreachedAt: item.dispatchSlaBreachedAt,
      allowedActions: allowedIncidentActions(item.status, actor.role),
      updatedAt: item.updatedAt,
    };
  }

  async timeline(id: string, actor: AuthenticatedUser) {
    if (actor.role === UserRole.REPORTER)
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Internal incident timeline is not available to REPORTER',
      });
    // Scope is enforced before entering the internal log reader.
    await this.access.requireReadable(id, actor);
    return this.logs.timeline(id);
  }

  async suggestionContext(id: string, actor: AuthenticatedUser) {
    const item = await this.access.requireReadable(id, actor);
    return {
      latitude: item.latitude,
      longitude: item.longitude,
      suggestedUnitTypes: item.incidentType?.suggestedUnitTypes ?? [],
    };
  }

  findAlertDuplicateCandidates(
    actor: AuthenticatedUser,
    incidentTypeId: string,
    from: Date,
    through: Date,
    box: BoundingBox,
  ) {
    const longitude =
      box.minLongitude <= box.maxLongitude
        ? 'incident.longitude BETWEEN :minLongitude AND :maxLongitude'
        : '(incident.longitude >= :minLongitude OR incident.longitude <= :maxLongitude)';
    return this.access
      .scoped(this.db.getRepository(Incident).createQueryBuilder('incident'), actor)
      .select([
        'incident.id',
        'incident.code',
        'incident.title',
        'incident.status',
        'incident.latitude',
        'incident.longitude',
        'incident.createdAt',
      ])
      .andWhere('incident.status IN (:...statuses)', { statuses: EDITABLE_INCIDENT_STATUSES })
      .andWhere('incident.incidentTypeId = :incidentTypeId', { incidentTypeId })
      .andWhere('incident.createdAt BETWEEN :from AND :through', { from, through })
      .andWhere('incident.latitude BETWEEN :minLatitude AND :maxLatitude', {
        minLatitude: box.minLatitude,
        maxLatitude: box.maxLatitude,
      })
      .andWhere(longitude, { minLongitude: box.minLongitude, maxLongitude: box.maxLongitude })
      .getMany();
  }

  // Internal E6 projection: caller authorizes Dispatch unit scope, including completed tasks.
  async dispatchSummaries(manager: EntityManager, ids: string[]) {
    const items = ids.length
      ? await manager.getRepository(Incident).find({
          where: { id: In([...new Set(ids)]) },
          relations: { incidentType: true },
        })
      : [];
    return new Map(
      items.map((item) => [
        item.id,
        {
          id: item.id,
          code: item.code,
          title: item.title,
          priority: item.priority,
          status: item.status,
          latitude: item.latitude,
          longitude: item.longitude,
          locationDescription: item.locationDescription,
          incidentType: item.incidentType
            ? {
                id: item.incidentType.id,
                code: item.incidentType.code,
                name: item.incidentType.name,
              }
            : null,
        },
      ]),
    );
  }

  private summary(item: Incident) {
    return {
      id: item.id,
      code: item.code,
      title: item.title,
      priority: item.priority,
      status: item.status,
      latitude: item.latitude,
      longitude: item.longitude,
      locationDescription: item.locationDescription,
      incidentType: item.incidentType
        ? { id: item.incidentType.id, code: item.incidentType.code, name: item.incidentType.name }
        : null,
      version: item.version,
      createdAt: item.createdAt,
    };
  }
}
