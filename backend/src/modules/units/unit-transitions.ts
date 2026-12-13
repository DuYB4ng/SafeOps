import { UnitStatus, UserRole } from '../../common/enums';
import { AuthenticatedUser } from '../auth/types/authenticated-user';

export function allowedUnitActions(
  unit: { id: string; status: UnitStatus },
  actor: AuthenticatedUser,
  activeDispatch = false,
): string[] {
  const own =
    actor.role === UserRole.RESPONDER && actor.unitId?.toLowerCase() === unit.id.toLowerCase();
  const actions: string[] = [];
  if ([UserRole.ADMIN, UserRole.OPERATOR].includes(actor.role)) actions.push('UPDATE');
  if (actor.role === UserRole.OPERATOR || own) actions.push('UPDATE_LOCATION');
  if (
    (own || [UserRole.OPERATOR, UserRole.COMMANDER].includes(actor.role)) &&
    unit.status !== UnitStatus.BUSY &&
    !activeDispatch
  ) {
    actions.push(unit.status === UnitStatus.OFFLINE ? 'SET_AVAILABLE' : 'SET_OFFLINE');
  }
  return actions;
}
