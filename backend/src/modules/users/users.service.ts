import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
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
      .where('LOWER(BTRIM(user.email)) = :email', { email: email.trim().toLowerCase() })
      .take(2)
      .getMany();
    return matches.length === 1 ? matches[0] : null;
  }

  findCurrentById(id: string, manager?: EntityManager, lock = false): Promise<User | null> {
    if (manager && lock)
      return manager
        .getRepository(User)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return (manager?.getRepository(User) ?? this.users).findOneBy({ id });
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
