import { ForbiddenException } from '@nestjs/common';
import { DispatchStatus as D, UserRole as R } from '../../common/enums';
import { ForbiddenScopeError, InvalidTransitionError } from '../../common/errors/business.errors';
import { findTransition, TransitionRule } from '../../common/state-machine/transition-rule';
import { AuthenticatedUser } from '../auth/types/authenticated-user';

export const DISPATCH_TRANSITIONS: readonly TransitionRule<D, R>[] = [
  { id: 'ACCEPT', from: [D.ASSIGNED], to: D.ACCEPTED, roles: [R.RESPONDER] },
  { id: 'DECLINE', from: [D.ASSIGNED], to: D.DECLINED, roles: [R.RESPONDER], requires: ['reason'] },
  { id: 'EN_ROUTE', from: [D.ACCEPTED], to: D.EN_ROUTE, roles: [R.RESPONDER] },
  { id: 'ON_SCENE', from: [D.EN_ROUTE], to: D.ON_SCENE, roles: [R.RESPONDER] },
  { id: 'DONE', from: [D.ON_SCENE], to: D.DONE, roles: [R.RESPONDER] },
  {
    id: 'CANCEL',
    from: [D.ASSIGNED, D.ACCEPTED, D.EN_ROUTE, D.ON_SCENE],
    to: D.CANCELLED,
    roles: [R.OPERATOR, R.COMMANDER],
    requires: ['reason'],
  },
];

export function assertDispatchScope(unitId: string, actor: AuthenticatedUser): void {
  if (actor.role === R.RESPONDER && actor.unitId?.toLowerCase() !== unitId.toLowerCase())
    throw new ForbiddenScopeError();
  if (![R.OPERATOR, R.COMMANDER, R.RESPONDER].includes(actor.role))
    throw new ForbiddenException({ code: 'FORBIDDEN_ROLE', message: 'Dispatch access denied' });
}

export function assertDispatchTransition(from: D, to: D, actor: AuthenticatedUser): void {
  const rule = findTransition(DISPATCH_TRANSITIONS, from, to);
  if (!rule) throw new InvalidTransitionError(from, to);
  if (!rule.roles.includes(actor.role))
    throw new ForbiddenException({ code: 'FORBIDDEN_ROLE', message: 'Dispatch action denied' });
}

export function allowedDispatchActions(
  item: { status: D; unitId: string },
  actor: AuthenticatedUser,
): string[] {
  if (actor.role === R.RESPONDER && actor.unitId?.toLowerCase() !== item.unitId.toLowerCase())
    return [];
  return DISPATCH_TRANSITIONS.filter(
    (rule) => rule.from.includes(item.status) && rule.roles.includes(actor.role),
  ).map((rule) => rule.id);
}
