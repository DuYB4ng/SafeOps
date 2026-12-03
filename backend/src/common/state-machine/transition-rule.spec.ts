import { DispatchStatus, UserRole } from '../enums';
import { findTransition, type TransitionRule } from './transition-rule';

const rules: readonly TransitionRule<DispatchStatus, UserRole>[] = [
  {
    id: 'TR-DP-02',
    from: [DispatchStatus.ASSIGNED],
    to: DispatchStatus.ACCEPTED,
    roles: [UserRole.RESPONDER],
  },
  {
    id: 'TR-DP-03',
    from: [DispatchStatus.ASSIGNED],
    to: DispatchStatus.DECLINED,
    roles: [UserRole.RESPONDER],
    requires: ['reason'],
  },
  {
    id: 'TR-DP-07',
    from: [
      DispatchStatus.ASSIGNED,
      DispatchStatus.ACCEPTED,
      DispatchStatus.EN_ROUTE,
      DispatchStatus.ON_SCENE,
    ],
    to: DispatchStatus.CANCELLED,
    roles: [UserRole.OPERATOR, UserRole.COMMANDER, 'SYSTEM'],
    requires: ['reason'],
  },
];

describe('findTransition', () => {
  it('matches both statuses and preserves rule metadata', () => {
    expect(findTransition(rules, DispatchStatus.ASSIGNED, DispatchStatus.ACCEPTED)).toBe(rules[0]);
    expect(findTransition(rules, DispatchStatus.ASSIGNED, DispatchStatus.DECLINED)).toBe(rules[1]);
  });

  it('supports multiple origins and rejects skipped or terminal transitions', () => {
    expect(findTransition(rules, DispatchStatus.ON_SCENE, DispatchStatus.CANCELLED)).toBe(rules[2]);
    expect(findTransition(rules, DispatchStatus.ASSIGNED, DispatchStatus.DONE)).toBeUndefined();
    expect(findTransition(rules, DispatchStatus.DONE, DispatchStatus.CANCELLED)).toBeUndefined();
    expect(findTransition([], DispatchStatus.ASSIGNED, DispatchStatus.ACCEPTED)).toBeUndefined();
  });
});
