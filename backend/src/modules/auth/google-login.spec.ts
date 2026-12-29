import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource, EntityManager } from 'typeorm';
import { UserRole } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('Google SafeOps session issuance', () => {
  const identity = {
    subject: 'google-123',
    email: 'new@gmail.com',
    fullName: 'New Reporter',
    authoritativeEmail: true,
  };
  const user = {
    id: 'new-id',
    email: identity.email,
    fullName: identity.fullName,
    role: UserRole.REPORTER,
    unitId: null,
    passwordVersion: 0,
    isActive: true,
  };
  const findCurrentById = jest.fn();
  const createInternal = jest.fn();
  const signAsync = jest.fn();
  const getOne = jest.fn();
  const getExists = jest.fn();
  const update = jest.fn();
  const save = jest.fn();
  const query = jest.fn();
  const builder = { withDeleted: () => builder, where: () => builder, getOne, getExists };
  const repo = { createQueryBuilder: () => builder, update };
  const tokens = { create: (value: unknown) => value, save };
  const manager = {
    query,
    getRepository: (entity: unknown) => (entity === User ? repo : tokens),
  } as unknown as EntityManager;
  const service = new AuthService(
    { findCurrentById, createInternal } as unknown as UsersService,
    { transaction: (run: (em: EntityManager) => unknown) => run(manager) } as unknown as DataSource,
    { signAsync } as unknown as JwtService,
    new ConfigService({ jwt: { accessTtl: '15m', refreshTtl: '7d' } }),
  );

  beforeEach(() => {
    jest.resetAllMocks();
    getOne.mockResolvedValue(null);
    getExists.mockResolvedValue(false);
    createInternal.mockResolvedValue(user);
    findCurrentById.mockResolvedValue(user);
    signAsync.mockResolvedValue('safeops-access');
  });

  it('forces new users to REPORTER and stores only a random bcrypt password', async () => {
    const result = await service.loginGoogle(identity);
    const [created, transactionManager] = createInternal.mock.calls[0] as [
      { role: UserRole; unitId: string | null; passwordHash: string },
      EntityManager,
    ];
    expect(created.role).toBe(UserRole.REPORTER);
    expect(created.unitId).toBeNull();
    expect(created.passwordHash).toMatch(/^\$2[ab]\$10\$/);
    expect(transactionManager).toBe(manager);
    expect(update).toHaveBeenCalledWith(user.id, { googleSubject: identity.subject });
    expect(result.user.role).toBe(UserRole.REPORTER);
    expect(result).not.toHaveProperty('user.googleSubject');
    expect(result).not.toHaveProperty('user.passwordHash');
    const [savedToken] = save.mock.calls[0] as [{ tokenHash: string; userId: string }];
    expect(savedToken.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(savedToken.userId).toBe(user.id);
  });

  it('never links an existing email automatically', async () => {
    getExists.mockResolvedValue(true);
    await expect(service.loginGoogle(identity)).rejects.toMatchObject({
      response: { code: 'GOOGLE_ACCOUNT_NOT_LINKED' },
    });
    expect(createInternal).not.toHaveBeenCalled();
    expect(signAsync).not.toHaveBeenCalled();
  });

  it('uses the current DB role for returning Google users', async () => {
    getOne.mockResolvedValue(user);
    findCurrentById.mockResolvedValue({ ...user, role: UserRole.OPERATOR });
    const result = await service.loginGoogle(identity);
    expect(result.user.role).toBe(UserRole.OPERATOR);
    expect(createInternal).not.toHaveBeenCalled();
  });

  it.each([null, { ...user, isActive: false }])(
    'rejects deleted or locked linked accounts',
    async (current) => {
      getOne.mockResolvedValue(user);
      findCurrentById.mockResolvedValue(current);
      await expect(service.loginGoogle(identity)).rejects.toThrow();
      expect(signAsync).not.toHaveBeenCalled();
      expect(createInternal).not.toHaveBeenCalled();
    },
  );

  it('rejects automatic signup with a third-party email', async () => {
    await expect(service.loginGoogle({ ...identity, authoritativeEmail: false })).rejects.toThrow();
    expect(createInternal).not.toHaveBeenCalled();
  });
});
