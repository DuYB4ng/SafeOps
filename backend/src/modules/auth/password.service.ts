import {
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { compare, hash } from 'bcrypt';
import { randomBytes, randomUUID } from 'node:crypto';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { UserRole } from '../../common/enums';
import { DomainEvents, UserSessionsInvalidatedEvent } from '../../common/events/domain-events';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto, ResetPasswordDto } from './dto/password.dto';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { PasswordEmailService } from './password-email.service';
import { SessionsService } from './sessions.service';
import { tokenHash } from './token.util';
import { AuthenticatedUser } from './types/authenticated-user';

@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);
  constructor(
    private readonly db: DataSource,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly email: PasswordEmailService,
    private readonly events: EventEmitter2,
  ) {}

  async change(actor: AuthenticatedUser, input: ChangePasswordDto, targetId = actor.id) {
    return this.safe(async () => {
      const target = await this.db.transaction(async (manager) => {
        const locked = await this.users.passwordUsersForUpdate(manager, [actor.id, targetId]);
        const current = locked.find((u) => u.id === actor.id);
        if (!current?.isActive) throw new ForbiddenException();
        if (targetId !== actor.id && current.role !== UserRole.ADMIN)
          throw new ForbiddenException();
        if (!(await compare(input.currentPassword, current.passwordHash)))
          throw this.invalid('CURRENT_PASSWORD_INVALID', 'Mật khẩu hiện tại không đúng.');
        const user = locked.find((u) => u.id === targetId.toLowerCase());
        if (!user) throw new NotFoundException('User not found');
        if (!user.isActive) throw this.invalid('ACCOUNT_INACTIVE', 'Tài khoản đang bị khóa.');
        await this.replace(manager, user, input.newPassword);
        return user.id;
      });
      await this.invalidate(target);
      return { changed: true as const };
    });
  }

  async forgot(email: string) {
    this.email.assertConfigured();
    return this.safe(async () => {
      const candidate = await this.users.findForLogin(email);
      if (!candidate?.isActive) return { accepted: true as const };
      const pending = await this.db.transaction(async (manager) => {
        const [user] = await this.users.passwordUsersForUpdate(manager, [candidate.id]);
        if (!user?.isActive) return null;
        const repo = manager.getRepository(PasswordResetToken);
        const existing = await repo.findOneBy({ userId: user.id });
        const now = new Date();
        if (existing && now.getTime() - existing.createdAt.getTime() < 60000) return null;
        const token = randomBytes(32).toString('hex');
        await repo.save(
          repo.create({
            ...(existing ? { id: existing.id } : {}),
            userId: user.id,
            createdAt: now,
            tokenHash: tokenHash(token),
            expiresAt: new Date(now.getTime() + 15 * 60000),
            consumedAt: null,
          }),
        );
        return { email: user.email, token };
      });
      // Do not make response time depend on SMTP or reveal whether an address exists.
      // No secret is logged or returned. Delivery failure is observable only in server logs.
      if (pending) {
        const startedAt = performance.now();
        void this.email.sendReset(pending.email, pending.token).catch(() => {
          this.logger.error(
            {
              provider: 'SMTP',
              operation: 'sendPasswordReset',
              durationMs: Math.round(performance.now() - startedAt),
              errorCode: 'SMTP_DELIVERY_FAILED',
            },
            'External service request failed',
          );
        });
      }
      return { accepted: true as const };
    });
  }

  async reset(input: ResetPasswordDto) {
    return this.safe(async () => {
      const digest = tokenHash(input.token);
      const candidate = await this.db
        .getRepository(PasswordResetToken)
        .findOneBy({ tokenHash: digest });
      if (!candidate) throw this.invalidReset();
      const id = await this.db.transaction(async (manager) => {
        const [user] = await this.users.passwordUsersForUpdate(manager, [candidate.userId]);
        const token = await manager.getRepository(PasswordResetToken).findOne({
          where: { id: candidate.id, tokenHash: digest },
          lock: { mode: 'pessimistic_write' },
        });
        if (
          !user?.isActive ||
          !token ||
          token.consumedAt ||
          token.expiresAt.getTime() <= Date.now()
        )
          throw this.invalidReset();
        await this.replace(manager, user, input.newPassword);
        return user.id;
      });
      await this.invalidate(id);
      return { changed: true as const };
    });
  }

  private async replace(manager: EntityManager, user: User, password: string) {
    if (await compare(password, user.passwordHash))
      throw this.invalid('PASSWORD_UNCHANGED', 'Mật khẩu mới phải khác mật khẩu hiện tại.');
    await this.users.replacePassword(manager, user, await hash(password, 10));
    await this.sessions.revokeAll(user.id, manager);
    await manager
      .getRepository(PasswordResetToken)
      .update({ userId: user.id, consumedAt: IsNull() }, { consumedAt: new Date() });
  }

  private async invalidate(userId: string) {
    const event: UserSessionsInvalidatedEvent = {
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      userId,
      reason: 'PASSWORD_CHANGED',
    };
    try {
      await this.events.emitAsync(DomainEvents.USER_SESSIONS_INVALIDATED, event);
    } catch {
      this.logger.error('Post-commit password session invalidation failed');
    }
  }

  private invalidReset() {
    return this.invalid(
      'PASSWORD_RESET_INVALID',
      'Liên kết không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu liên kết mới.',
    );
  }
  private invalid(code: string, message: string) {
    return new UnprocessableEntityException({ code, message });
  }
  private async safe<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException('Password operation failed');
    }
  }
}
