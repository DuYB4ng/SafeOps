import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource, EntityManager } from 'typeorm';
import { UserRole } from '../../common/enums';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { tokenHash, ttlSeconds } from './token.util';
import { hash } from 'bcrypt';

describe('AuthService boundaries', () => {
  const createReporter = jest.fn();
  const findForLogin = jest.fn();
  const findCurrentById = jest.fn();
  const transaction = jest.fn();
  let service: AuthService;
  beforeEach(() => {
    jest.resetAllMocks();
    service = new AuthService(
      { createReporter, findForLogin, findCurrentById } as unknown as UsersService,
      { transaction } as unknown as DataSource,
      {} as JwtService,
      new ConfigService({ jwt: { accessTtl: '15m', refreshTtl: '7d' } }),
    );
  });

  it('hashes password and returns only an allowlisted profile', async () => {
    createReporter.mockImplementation((input: { passwordHash: string }) =>
      Promise.resolve({
        ...input,
        id: 'id',
        email: 'a@example.com',
        fullName: 'A',
        role: UserRole.REPORTER,
        unitId: null,
        isActive: true,
      }),
    );
    const result = await service.register({
      email: 'a@example.com',
      fullName: 'A',
      password: 'Example123!',
    });
    const calls = createReporter.mock.calls as [{ passwordHash: string }][];
    const input = calls[0][0];
    expect(input.passwordHash).toMatch(/^\$2[ab]\$10\$/);
    expect(result).not.toHaveProperty('passwordHash');
    expect(result.unitId).toBeNull();
  });

  it('sanitizes unexpected database errors even in development', async () => {
    findForLogin.mockRejectedValue(new Error('SQL with private-password'));
    await expect(service.login({ email: 'a@example.com', password: 'example' })).rejects.toThrow(
      'Authentication operation failed',
    );
  });

  it('uses the transaction manager to lock and reject a revoked token', async () => {
    const findOne = jest.fn().mockResolvedValue({ isRevoked: true });
    const getRepository = jest.fn().mockReturnValue({ findOne });
    transaction.mockImplementation((operation: (manager: EntityManager) => Promise<unknown>) =>
      operation({ getRepository } as unknown as EntityManager),
    );
    await expect(service.refresh('revoked-token')).rejects.toThrow();
    expect(findOne).toHaveBeenCalledWith({
      where: { tokenHash: tokenHash('revoked-token') },
    });
    expect(findCurrentById).not.toHaveBeenCalled();
  });

  it('parses bounded TTL seconds and hashes deterministically', () => {
    expect(ttlSeconds('15m')).toBe(900);
    expect(ttlSeconds('7d')).toBe(604800);
    expect(() => ttlSeconds('invalid')).toThrow();
    expect(() => ttlSeconds('999999999999999999999d')).toThrow();
    expect(tokenHash('example')).toHaveLength(64);
  });

  it('rejects a login whose password was changed while it waited for the account lock', async () => {
    findForLogin.mockResolvedValue({
      id: 'id',
      isActive: true,
      passwordHash: await hash('Previous-123!', 10),
      passwordVersion: 0,
    });
    findCurrentById.mockResolvedValue({ id: 'id', isActive: true, passwordVersion: 1 });
    transaction.mockImplementation((operation: (manager: EntityManager) => Promise<unknown>) =>
      operation({} as EntityManager),
    );
    await expect(
      service.login({ email: 'user@example.test', password: 'Previous-123!' }),
    ).rejects.toThrow('Email, password or session is invalid');
  });
});
