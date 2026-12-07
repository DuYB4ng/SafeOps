import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { UserRole } from '../../common/enums';
import { DomainEvents, UserSessionsInvalidatedEvent } from '../../common/events/domain-events';
import { SessionsService } from '../auth/sessions.service';
import { toAuthenticatedUser } from '../auth/types/authenticated-user';
import { UnitsDirectoryService } from '../units/units-directory.service';
import {
  ChangeRoleDto,
  ChangeUserStatusDto,
  CreateUserDto,
  UpdateUserDto,
  UserQueryDto,
} from './dto/admin-user.dto';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

export function toAdminUser(user: User) {
  return { ...toAuthenticatedUser(user), createdAt: user.createdAt, updatedAt: user.updatedAt };
}

@Injectable()
export class UsersAdminService {
  constructor(
    private readonly db: DataSource,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly units: UnitsDirectoryService,
    private readonly events: EventEmitter2,
  ) {}

  list(query: UserQueryDto) {
    return this.safe(async () => {
      const qb = this.db.getRepository(User).createQueryBuilder('u');
      if (query.role) qb.andWhere('u.role = :role', { role: query.role });
      if (query.isActive !== undefined)
        qb.andWhere('u.isActive = :active', { active: query.isActive === 'true' });
      if (query.search?.trim()) {
        const search = `%${query.search.trim().replace(/[\\%_]/g, '\\$&')}%`;
        qb.andWhere('(u.fullName ILIKE :search OR u.email ILIKE :search)', { search });
      }
      const [items, total] = await qb
        .orderBy('u.createdAt', 'DESC')
        .addOrderBy('u.id', 'ASC')
        .skip((query.page - 1) * query.limit)
        .take(query.limit)
        .getManyAndCount();
      return {
        data: items.map(toAdminUser),
        meta: {
          total,
          page: query.page,
          limit: query.limit,
          totalPages: Math.ceil(total / query.limit),
        },
      };
    });
  }

  unitOptions() {
    return this.safe(() => this.units.options());
  }

  detail(id: string) {
    return this.safe(async () => {
      const user = await this.users.findCurrentById(id);
      if (!user) throw new NotFoundException('User not found');
      return toAdminUser(user);
    });
  }

  create(input: CreateUserDto) {
    return this.safe(async () => {
      const passwordHash = await hash(input.password, 10);
      return this.db.transaction(async (manager) => {
        const unitId = await this.resolveUnit(input.role, input.unitId, manager);
        return toAdminUser(
          await this.users.createInternal({ ...input, passwordHash, unitId }, manager),
        );
      });
    });
  }

  update(id: string, input: UpdateUserDto) {
    return this.mutate(id, async (user, manager) => {
      if (input.fullName !== undefined) user.fullName = input.fullName;
      if (input.phone !== undefined) user.phone = input.phone;
      if (input.unitId !== undefined) {
        const unitId = await this.resolveUnit(user.role, input.unitId, manager);
        if (unitId !== user.unitId) {
          user.unitId = unitId;
          return 'UNIT_CHANGED';
        }
      }
      return undefined;
    });
  }

  changeRole(id: string, input: ChangeRoleDto) {
    return this.mutate(id, async (user, manager) => {
      // Remaining in RESPONDER can retain the existing unit; entering it must supply one.
      const candidate =
        input.unitId === undefined && input.role === user.role ? user.unitId : input.unitId;
      const unitId = await this.resolveUnit(input.role, candidate, manager);
      const changed = input.role !== user.role || unitId !== user.unitId;
      user.role = input.role;
      user.unitId = unitId;
      return changed ? 'ROLE_CHANGED' : undefined;
    });
  }

  changeStatus(id: string, input: ChangeUserStatusDto, actorId: string) {
    return this.mutate(id, (user) => {
      // PostgreSQL UUIDs are case-insensitive; compare the locked, canonical identity.
      if (user.id === actorId && !input.isActive)
        throw new UnprocessableEntityException({
          code: 'SELF_LOCK_FORBIDDEN',
          message: 'You cannot lock your own account',
        });
      const locked = !input.isActive;
      user.isActive = input.isActive;
      return Promise.resolve(locked ? 'ACCOUNT_LOCKED' : undefined);
    });
  }

  private mutate(
    id: string,
    change: (
      user: User,
      manager: EntityManager,
    ) => Promise<UserSessionsInvalidatedEvent['reason'] | undefined>,
  ) {
    return this.safe(async () => {
      const result = await this.db.transaction(async (manager) => {
        const user = await manager
          .getRepository(User)
          .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!user) throw new NotFoundException('User not found');
        const reason = await change(user, manager);
        await manager.save(User, user);
        if (reason) await this.sessions.revokeAll(user.id, manager);
        return { user: toAdminUser(user), reason };
      });
      if (result.reason) {
        const event: UserSessionsInvalidatedEvent = {
          eventId: randomUUID(),
          occurredAt: new Date().toISOString(),
          userId: result.user.id,
          reason: result.reason,
        };
        // Database transaction has committed; E7 subscribes to disconnect user:{userId}.
        this.events.emit(DomainEvents.USER_SESSIONS_INVALIDATED, event);
      }
      return result.user;
    });
  }

  private async resolveUnit(
    role: UserRole,
    unitId: string | null | undefined,
    manager: EntityManager,
  ) {
    if (role !== UserRole.RESPONDER) {
      if (unitId != null)
        throw new UnprocessableEntityException({
          code: 'INVALID_UNIT',
          message: 'Only RESPONDER can belong to a unit',
        });
      return null;
    }
    if (!unitId)
      throw new UnprocessableEntityException({
        code: 'UNIT_REQUIRED',
        message: 'RESPONDER requires a unitId',
      });
    return this.units.requireUnit(unitId, manager);
  }

  private async safe<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException('User administration operation failed');
    }
  }
}
