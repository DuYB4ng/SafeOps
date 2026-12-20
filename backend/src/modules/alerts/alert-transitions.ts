import { AlertStatus, UserRole } from '../../common/enums';
import type { TransitionRule } from '../../common/state-machine/transition-rule';

export const ALERT_TRANSITIONS = {
  confirm: {
    id: 'TR-AL-01',
    from: [AlertStatus.NEW],
    to: AlertStatus.CONFIRMED,
    roles: [UserRole.OPERATOR],
  },
  dismiss: {
    id: 'TR-AL-02',
    from: [AlertStatus.NEW],
    to: AlertStatus.DISMISSED,
    roles: [UserRole.OPERATOR],
    requires: ['reason'],
  },
  merge: {
    id: 'TR-AL-03',
    from: [AlertStatus.NEW],
    to: AlertStatus.MERGED,
    roles: [UserRole.OPERATOR],
  },
} as const satisfies Record<string, TransitionRule<AlertStatus, UserRole>>;
