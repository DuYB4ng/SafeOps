import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, QueryFailedError, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async findForLogin(email: string): Promise<User | null> {
    // Reject ambiguous legacy case variants instead of choosing an arbitrary account.
    const matches = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .addSelect('user.passwordVersion')
      .where('LOWER(BTRIM(user.email)) = :email', { email: email.trim().toLowerCase() })
      .take(2)
      .getMany();
    return matches.length === 1 ? matches[0] : null;
  }

  findCurrentById(id: string, manager?: EntityManager, lock = false): Promise<User | null> {
    if (manager && lock)
      return manager
        .getRepository(User)
        .createQueryBuilder('user')
        .addSelect('user.passwordVersion')
        .where('user.id = :id', { id })
        .setLock('pessimistic_write')
        .getOne();
    return (manager?.getRepository(User) ?? this.users)
      .createQueryBuilder('user')
      .addSelect('user.passwordVersion')
      .where('user.id = :id', { id })
      .getOne();
  }

  passwordUsersForUpdate(manager: EntityManager, ids: string[]) {
    return manager
      .getRepository(User)
      .createQueryBuilder('user')
      .addSelect(['user.passwordHash', 'user.passwordVersion'])
      .where('user.id IN (:...ids)', { ids: [...new Set(ids)] })
      .orderBy('user.id', 'ASC')
      .setLock('pessimistic_write')
      .getMany();
  }

  async replacePassword(manager: EntityManager, user: User, passwordHash: string) {
    await manager.getRepository(User).update(user.id, {
      passwordHash,
      passwordVersion: user.passwordVersion + 1,
    });
  }

  async updateContact(
    manager: EntityManager,
    id: string,
    changes: { fullName?: string; phone?: string | null },
  ): Promise<void> {
    await manager.getRepository(User).update(id, {
      ...(changes.fullName !== undefined ? { fullName: changes.fullName } : {}),
      ...(changes.phone !== undefined ? { phone: changes.phone } : {}),
    });
  }

  async responderIdsForUnits(
    manager: EntityManager,
    unitIds: string[],
  ): Promise<Map<string, string[]>> {
    if (!unitIds.length) return new Map();
    const users = await manager
      .getRepository(User)
      .createQueryBuilder('user')
      .select(['user.id', 'user.unitId'])
      .where('user.unitId IN (:...unitIds)', { unitIds })
      .andWhere('user.role = :role AND user.isActive = true', { role: UserRole.RESPONDER })
      .getMany();
    const result = new Map<string, string[]>();
    for (const user of users)
      if (user.unitId) result.set(user.unitId, [...(result.get(user.unitId) ?? []), user.id]);
    return result;
  }

  async activeIds(manager: EntityManager, ids: readonly string[]): Promise<string[]> {
    if (!ids.length) return [];
    const users = await manager.getRepository(User).find({
      where: { id: In([...new Set(ids)]), isActive: true },
      select: { id: true },
      order: { id: 'ASC' },
    });
    return users.map((user) => user.id);
  }

  unitMembers(unitId: string) {
    return this.users.find({
      where: { unitId, role: UserRole.RESPONDER },
      select: { id: true, fullName: true, isActive: true },
      order: { fullName: 'ASC', id: 'ASC' },
    });
  }

  async activeOperatorIds(manager: EntityManager): Promise<string[]> {
    return this.activeRoleIds(manager, [UserRole.OPERATOR]);
  }

  async activeRoleIds(manager: EntityManager, roles: readonly UserRole[]): Promise<string[]> {
    const users = await manager.getRepository(User).find({
      where: { role: In([...roles]), isActive: true },
      select: { id: true },
      order: { id: 'ASC' },
    });
    return users.map((user) => user.id);
  }

  async createReporter(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone?: string;
  }): Promise<User> {
    return this.createInternal({ ...input, role: UserRole.REPORTER, unitId: null });
  }

  async createInternal(
    input: {
      email: string;
      passwordHash: string;
      fullName: string;
      phone?: string | null;
      role: UserRole;
      unitId: string | null;
    },
    manager?: EntityManager,
  ): Promise<User> {
    const repository = manager?.getRepository(User) ?? this.users;
    const email = input.email.trim().toLowerCase();
    const exists = await repository
      .createQueryBuilder('user')
      .where('LOWER(BTRIM(user.email)) = :email', { email })
      .getExists();
    if (exists) throw this.duplicateEmail();
    try {
      return await repository.save(
        repository.create({
          email,
          passwordHash: input.passwordHash,
          fullName: input.fullName,
          phone: input.phone ?? null,
          role: input.role,
          unitId: input.unitId,
          isActive: true,
        }),
      );
    } catch (error: unknown) {
      if (error instanceof QueryFailedError) {
        const driver = error.driverError as { code?: string; constraint?: string };
        if (driver.code === '23505' && driver.constraint === 'UQ_users_email') {
          throw this.duplicateEmail();
        }
      }
      throw error;
    }
  }

  private duplicateEmail(): ConflictException {
    return new ConflictException({
      code: 'EMAIL_ALREADY_EXISTS',
      message: 'Email is already registered',
    });
  }
}
