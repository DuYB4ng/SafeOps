import { ForbiddenException } from '@nestjs/common';
import { IncidentStatus as S, UserRole as R } from '../../common/enums';
import { InvalidTransitionError } from '../../common/errors/business.errors';
import { findTransition, TransitionRule } from '../../common/state-machine/transition-rule';

export const EDITABLE_INCIDENT_STATUSES = [
  S.NEW,
  S.CONFIRMED,
  S.DISPATCHED,
  S.IN_PROGRESS,
] as const;
export const DISPATCHABLE_INCIDENT_STATUSES = [S.CONFIRMED, S.DISPATCHED, S.IN_PROGRESS] as const;

export const INCIDENT_TRANSITIONS: readonly TransitionRule<S, R>[] = [
  { id: 'TR-IN-01', from: [S.NEW], to: S.CONFIRMED, roles: [R.OPERATOR, R.COMMANDER] },
  { id: 'TR-IN-02', from: [S.CONFIRMED], to: S.DISPATCHED, roles: ['SYSTEM'] },
  { id: 'TR-IN-03', from: [S.DISPATCHED], to: S.IN_PROGRESS, roles: ['SYSTEM'] },
  { id: 'TR-IN-04', from: [S.IN_PROGRESS], to: S.RESOLVED, roles: ['SYSTEM'] },
  { id: 'TR-IN-05', from: [S.DISPATCHED, S.IN_PROGRESS], to: S.CONFIRMED, roles: ['SYSTEM'] },
  { id: 'TR-IN-06', from: [S.IN_PROGRESS], to: S.DISPATCHED, roles: ['SYSTEM'] },
  {
    id: 'TR-IN-07',
    from: [S.RESOLVED],
    to: S.CLOSED,
    roles: [R.OPERATOR, R.COMMANDER],
    requires: ['resolutionNote'],
  },
  {
    id: 'TR-IN-08',
    from: EDITABLE_INCIDENT_STATUSES,
    to: S.CANCELLED,
    roles: [R.OPERATOR, R.COMMANDER],
    requires: ['reason'],
  },
  {
    id: 'TR-IN-09',
    from: [S.RESOLVED, S.CLOSED],
    to: S.CONFIRMED,
    roles: [R.COMMANDER],
    requires: ['reason'],
  },
];

export function assertIncidentTransition(from: S, to: S, role: R): void {
  const rule = findTransition(INCIDENT_TRANSITIONS, from, to);
  if (!rule || rule.roles.includes('SYSTEM')) throw new InvalidTransitionError(from, to);
  if (!rule.roles.includes(role)) {
    throw new ForbiddenException({
      code: 'FORBIDDEN_ROLE',
      message: 'Incident action is not permitted',
    });
  }
}

export function allowedIncidentActions(status: S, role: R): string[] {
  if (role !== R.OPERATOR && role !== R.COMMANDER) return [];
  const actions: string[] = [];
  if (EDITABLE_INCIDENT_STATUSES.some((s) => s === status))
    actions.push('UPDATE', 'CHANGE_PRIORITY');
  if (DISPATCHABLE_INCIDENT_STATUSES.some((s) => s === status)) actions.push('DISPATCH');
  const names: Record<string, string> = {
    'TR-IN-01': 'CONFIRM',
    'TR-IN-07': 'CLOSE',
    'TR-IN-08': 'CANCEL',
    'TR-IN-09': 'REOPEN',
  };
  for (const rule of INCIDENT_TRANSITIONS) {
    if (names[rule.id] && rule.from.includes(status) && rule.roles.includes(role))
      actions.push(names[rule.id]);
  }
  return actions;
}
