import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource, EntityManager } from 'typeorm';
import { compare, hash, hashSync } from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthenticatedUser, toAuthenticatedUser } from './types/authenticated-user';
import { tokenHash, ttlSeconds } from './token.util';
import { UserRole } from '../../common/enums';
import { UpdateProfileDto } from './dto/update-profile.dto';

const DUMMY_HASH = hashSync('safeops-dummy-password-not-an-account', 10);

@Injectable()
export class AuthService {
  private readonly accessSeconds: number;
  private readonly refreshSeconds: number;

  constructor(
    private readonly users: UsersService,
    private readonly db: DataSource,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.accessSeconds = ttlSeconds(config.getOrThrow<string>('jwt.accessTtl'));
    this.refreshSeconds = ttlSeconds(config.getOrThrow<string>('jwt.refreshTtl'));
  }

  register(input: RegisterDto): Promise<AuthenticatedUser> {
    return this.safe(async () =>
      toAuthenticatedUser(
        await this.users.createReporter({
          email: input.email,
          fullName: input.fullName,
          phone: input.phone,
          passwordHash: await hash(input.password, 10),
        }),
      ),
    );
  }

  updateProfile(id: string, input: UpdateProfileDto): Promise<AuthenticatedUser> {
    return this.safe(async () => {
      if (input.fullName === undefined && input.phone === undefined)
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: 'No profile fields provided',
        });
      return this.db.transaction(async (manager) => {
        const user = await this.users.findCurrentById(id, manager, true);
        if (!user?.isActive) throw this.unauthorized();
        if (user.role !== UserRole.REPORTER)
          throw new ForbiddenException({
            code: 'FORBIDDEN_ROLE',
            message: 'Reporter profile only',
          });
        const changes = {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
        };
        await this.users.updateContact(manager, user.id, changes);
        return toAuthenticatedUser(Object.assign(user, changes));
      });
    });
  }

  login(input: LoginDto) {
    return this.safe(async () => {
      const user = await this.users.findForLogin(input.email);
      const matches = await compare(input.password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !user.isActive || !matches) throw this.unauthorized();
      return this.db.transaction(async (manager) => {
        // Same account -> token lock order as E2 revocation. Recheck after password verification.
        const current = await this.users.findCurrentById(user.id, manager, true);
        if (!current?.isActive) throw this.unauthorized();
        if (current.passwordVersion !== user.passwordVersion) throw this.unauthorized();
        const pair = await this.issuePair(current, manager);
        return { ...pair, user: toAuthenticatedUser(current) };
      });
    });
  }

  loginGoogle(identity: {
    subject: string;
    email: string;
    fullName: string;
    authoritativeEmail: boolean;
  }) {
    return this.safe(() =>
      this.db.transaction(async (manager) => {
        // Serialize duplicate first-login requests for this identity. Row locking below
        // uses the same account -> refresh-token ordering as password login/revocation.
        await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
          `google:${identity.subject}`,
        ]);
        const repository = manager.getRepository(User);
        const existing = await repository
          .createQueryBuilder('user')
          .withDeleted()
          .where('user.googleSubject = :subject', { subject: identity.subject })
          .getOne();
        let current: User;
        if (existing) {
          const user = await this.users.findCurrentById(existing.id, manager, true);
          if (!user?.isActive) throw this.unauthorized();
          current = user;
        } else {
          if (!identity.authoritativeEmail) throw this.unauthorized();
          const duplicate = await repository
            .createQueryBuilder('user')
            .withDeleted()
            .where('LOWER(BTRIM(user.email)) = :email', { email: identity.email })
            .getExists();
          if (duplicate)
            throw new ConflictException({
              code: 'GOOGLE_ACCOUNT_NOT_LINKED',
              message: 'Sign in with your existing account; Google is not linked',
            });
          current = await this.users.createInternal(
            {
              email: identity.email,
              fullName: identity.fullName,
              passwordHash: await hash(randomBytes(32).toString('hex'), 10),
              role: UserRole.REPORTER,
              unitId: null,
            },
            manager,
          );
          await repository.update(current.id, { googleSubject: identity.subject });
        }
        return { ...(await this.issuePair(current, manager)), user: toAuthenticatedUser(current) };
      }),
    );
  }

  refresh(rawToken: string) {
    return this.safe(() =>
      this.db.transaction(async (manager) => {
        const repository = manager.getRepository(RefreshToken);
        const candidate = await repository.findOne({ where: { tokenHash: tokenHash(rawToken) } });
        if (!candidate || candidate.isRevoked || candidate.expiresAt.getTime() <= Date.now())
          throw this.unauthorized();
        const user = await this.users.findCurrentById(candidate.userId, manager, true);
        if (!user?.isActive) throw this.unauthorized();
        const record = await manager.getRepository(RefreshToken).findOne({
          where: { tokenHash: tokenHash(rawToken) },
          lock: { mode: 'pessimistic_write' },
        });
        if (!record || record.isRevoked || record.expiresAt.getTime() <= Date.now()) {
          throw this.unauthorized();
        }
        await manager.update(RefreshToken, { id: record.id }, { isRevoked: true });
        return this.issuePair(user, manager);
      }),
    );
  }

  logout(userId: string, rawToken: string): Promise<{ loggedOut: true }> {
    return this.safe(() =>
      this.db.transaction(async (manager) => {
        const record = await manager.getRepository(RefreshToken).findOne({
          where: { tokenHash: tokenHash(rawToken) },
          lock: { mode: 'pessimistic_write' },
        });
        if (!record) throw this.unauthorized();
        if (record.userId !== userId) {
          throw new ForbiddenException({
            code: 'FORBIDDEN_SCOPE',
            message: 'Token belongs to another user',
          });
        }
        if (!record.isRevoked)
          await manager.update(RefreshToken, { id: record.id }, { isRevoked: true });
        return { loggedOut: true };
      }),
    );
  }

  private async issuePair(user: User, manager: EntityManager) {
    const refreshToken = randomBytes(32).toString('hex');
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
      unitId: user.unitId ?? null,
      pv: user.passwordVersion,
    });
    const repository = manager.getRepository(RefreshToken);
    await repository.save(
      repository.create({
        userId: user.id,
        tokenHash: tokenHash(refreshToken),
        expiresAt: new Date(Date.now() + this.refreshSeconds * 1000),
        isRevoked: false,
      }),
    );
    return { accessToken, refreshToken, expiresIn: this.accessSeconds };
  }

  private unauthorized(): UnauthorizedException {
    return new UnauthorizedException({
      code: 'UNAUTHORIZED',
      message: 'Email, password or session is invalid',
    });
  }

  private async safe<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      if (error instanceof HttpException) throw error;
      // Never expose SQL parameters, token hashes or driver errors, even in development.
      throw new InternalServerErrorException('Authentication operation failed');
    }
  }
}
