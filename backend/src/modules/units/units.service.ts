import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { UnitStatus, UserRole } from '../../common/enums';
import { DomainEvents, UnitUpdatedEvent } from '../../common/events/domain-events';
import {
  ConcurrentModificationError,
  ForbiddenScopeError,
  UnitHasActiveDispatchError,
} from '../../common/errors/business.errors';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { DispatchIncidentService } from '../dispatch/dispatch-incident.service';
import { IncidentsReadService } from '../incidents/incidents-read.service';
import { UsersService } from '../users/users.service';
import {
  CreateUnitDto,
  UnitLocationDto,
  UnitQueryDto,
  UpdateUnitDto,
  UpdateUnitLocationDto,
  UpdateUnitStatusDto,
} from './dto/unit.dto';
import { Unit } from './entities/unit.entity';
import { rankUnitSuggestions } from './rank-unit-suggestions';
import { allowedUnitActions } from './unit-transitions';

@Injectable()
export class UnitsService {
  private readonly logger = new Logger(UnitsService.name);
  constructor(
    private readonly db: DataSource,
    private readonly events: EventEmitter2,
    private readonly dispatches: DispatchIncidentService,
    private readonly incidents: IncidentsReadService,
    private readonly users: UsersService,
  ) {}

  async list(input: UnitQueryDto, actor: AuthenticatedUser) {
    const query = this.db.getRepository(Unit).createQueryBuilder('unit');
    if (input.type) query.andWhere('unit.type = :type', { type: input.type });
    if (input.status) query.andWhere('unit.status = :status', { status: input.status });
    if (input.search)
      query.andWhere('(unit.name ILIKE :search OR unit.area ILIKE :search)', {
        search: `%${input.search.replace(/[\\%_]/g, '\\$&')}%`,
      });
    const [items, total] = await query
      .orderBy('unit.name', 'ASC')
      .addOrderBy('unit.id', 'ASC')
      .skip((input.page - 1) * input.limit)
      .take(input.limit)
      .getManyAndCount();
    const activeIds = await this.dispatches.activeUnitIdsFor(
      this.db.manager,
      items.map((item) => item.id),
    );
    return {
      data: items.map((item) => this.present(item, actor, activeIds.has(item.id))),
      meta: {
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.ceil(total / input.limit),
        allowedActions: [UserRole.ADMIN, UserRole.OPERATOR].includes(actor.role) ? ['CREATE'] : [],
      },
    };
  }

  async detail(id: string, actor: AuthenticatedUser) {
    this.scope(id, actor);
    const item = await this.db.getRepository(Unit).findOneBy({ id });
    if (!item) throw new NotFoundException('Unit not found');
    const active = await this.dispatches.hasActiveForUnit(this.db.manager, item.id);
    return { ...this.present(item, actor, active), members: await this.users.unitMembers(item.id) };
  }

  async create(input: CreateUnitDto, actor: AuthenticatedUser) {
    this.locationPair(input, false);
    const item = await this.db.transaction((manager) =>
      manager.getRepository(Unit).save(
        manager.getRepository(Unit).create({
          ...input,
          status: UnitStatus.OFFLINE,
          area: input.area ?? null,
          contactInfo: input.contactInfo ?? null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
        }),
      ),
    );
    await this.publish(item);
    return this.present(item, actor, false);
  }

  async update(id: string, input: UpdateUnitDto, actor: AuthenticatedUser) {
    const { version, ...fields } = input;
    if (!Object.values(fields).some((value) => value !== undefined))
      throw new BadRequestException('Provide at least one field');
    return this.mutate(id, version, actor, (item) => {
      Object.assign(item, fields);
    });
  }

  async status(id: string, input: UpdateUnitStatusDto, actor: AuthenticatedUser) {
    this.scope(id, actor);
    return this.mutate(id, input.version, actor, async (item, manager) => {
      if (
        item.status === UnitStatus.BUSY ||
        (await this.dispatches.hasActiveForUnit(manager, item.id))
      )
        throw new UnitHasActiveDispatchError();
      item.status = input.status;
    });
  }

  async location(id: string, input: UpdateUnitLocationDto, actor: AuthenticatedUser) {
    this.scope(id, actor);
    this.locationPair(input, true);
    return this.mutate(id, input.version, actor, (item) => {
      item.latitude = input.latitude ?? null;
      item.longitude = input.longitude ?? null;
    });
  }

  async suggestions(id: string, actor: AuthenticatedUser) {
    // The existing E4 access service owns Incident reads; no cross-module Repository injection.
    const classification = await this.incidents.suggestionContext(id, actor);
    const items = await this.db
      .getRepository(Unit)
      .find({ where: { status: UnitStatus.AVAILABLE } });
    const ranked = rankUnitSuggestions(items, classification, classification.suggestedUnitTypes);
    const activeIds = await this.dispatches.activeUnitIdsFor(
      this.db.manager,
      items.map((item) => item.id),
    );
    return {
      incidentId: id,
      data: ranked.map((item) => ({
        ...this.present(item, actor, activeIds.has(item.id)),
        distanceMeters: item.distanceMeters,
        recommended: item.recommended,
        groupLabel: item.groupLabel,
      })),
    };
  }

  private scope(id: string, actor: AuthenticatedUser) {
    if (actor.role === UserRole.RESPONDER && actor.unitId?.toLowerCase() !== id.toLowerCase())
      throw new ForbiddenScopeError();
  }

  private locationPair(input: UnitLocationDto, required: boolean) {
    const lat = input.latitude;
    const lng = input.longitude;
    if (lat === undefined && lng === undefined && !required) return;
    if ((lat === null && lng === null) || (typeof lat === 'number' && typeof lng === 'number'))
      return;
    throw new BadRequestException('Provide both latitude and longitude, or null for both');
  }

  private async mutate(
    id: string,
    version: number,
    actor: AuthenticatedUser,
    change: (item: Unit, manager: EntityManager) => void | Promise<void>,
  ) {
    const result = await this.db.transaction(async (manager) => {
      const repository = manager.getRepository(Unit);
      const item = await repository.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!item) throw new NotFoundException('Unit not found');
      if (item.version !== version) throw new ConcurrentModificationError();
      const previousStatus = item.status;
      await change(item, manager);
      const update = await repository.update(
        { id: item.id, version },
        {
          name: item.name,
          type: item.type,
          area: item.area,
          contactInfo: item.contactInfo,
          status: item.status,
          latitude: item.latitude,
          longitude: item.longitude,
        },
      );
      if (update.affected !== 1) throw new ConcurrentModificationError();
      const updated = await repository.findOneByOrFail({ id: item.id });
      const active = await this.dispatches.hasActiveForUnit(manager, item.id);
      return { item: updated, previousStatus, data: this.present(updated, actor, active) };
    });
    await this.publish(result.item, result.previousStatus);
    return result.data;
  }

  private present(item: Unit, actor: AuthenticatedUser, active: boolean) {
    return {
      id: item.id,
      name: item.name,
      type: item.type,
      status: item.status,
      area: item.area,
      contactInfo: item.contactInfo,
      latitude: item.latitude,
      longitude: item.longitude,
      version: item.version,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      allowedActions: allowedUnitActions(item, actor, active),
    };
  }

  private async publish(item: Unit, previousStatus?: UnitStatus) {
    const event: UnitUpdatedEvent = {
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      unitId: item.id,
      status: item.status,
      ...(previousStatus ? { previousStatus } : {}),
      ...(item.latitude !== null && item.longitude !== null
        ? { location: { lat: item.latitude, lng: item.longitude } }
        : {}),
    };
    try {
      await this.events.emitAsync(DomainEvents.UNIT_UPDATED, event);
    } catch {
      this.logger.error(`Post-commit unit.updated listener failed; eventId=${event.eventId}`);
    }
  }
}
