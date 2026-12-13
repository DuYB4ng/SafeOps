import { AlertStatus, UserRole } from '../../common/enums';
import type { TransitionRule } from '../../common/state-machine/transition-rule';

export const DISMISS_ALERT_TRANSITION = {
  id: 'TR-AL-02',
  from: [AlertStatus.NEW],
  to: AlertStatus.DISMISSED,
  roles: [UserRole.OPERATOR],
  requires: ['reason'],
} as const satisfies TransitionRule<AlertStatus, UserRole>;
