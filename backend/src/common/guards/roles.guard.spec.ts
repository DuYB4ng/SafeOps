import { Controller, ExecutionContext, Get } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../enums';
import { Roles } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

@Roles(UserRole.ADMIN)
@Controller()
class FixtureController {
  @Roles(UserRole.COMMANDER)
  @Get()
  command(this: void) {}
  fallback(this: void) {}
}

describe('RolesGuard metadata', () => {
  const guard = new RolesGuard(new Reflector());
  function context(handler: () => void, role?: UserRole) {
    return {
      getHandler: () => handler,
      getClass: () => FixtureController,
      switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }),
    } as unknown as ExecutionContext;
  }
  it('method overrides controller; ADMIN has no implicit bypass', () => {
    expect(
      guard.canActivate(context(FixtureController.prototype.command, UserRole.COMMANDER)),
    ).toBe(true);
    expect(() =>
      guard.canActivate(context(FixtureController.prototype.command, UserRole.ADMIN)),
    ).toThrow();
  });
  it('falls back to controller metadata and denies missing identity', () => {
    expect(guard.canActivate(context(FixtureController.prototype.fallback, UserRole.ADMIN))).toBe(
      true,
    );
    expect(() => guard.canActivate(context(FixtureController.prototype.fallback))).toThrow();
  });
});
