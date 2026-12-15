import { IncidentPriority } from '../../common/enums';

// overview.md §5.2. Minutes from receivedAt / confirmedAt, never from reopen time.
export const SLA_MINUTES: Record<IncidentPriority, { CONFIRM: number; DISPATCH: number }> = {
  CRITICAL: { CONFIRM: 2, DISPATCH: 5 },
  HIGH: { CONFIRM: 5, DISPATCH: 10 },
  MEDIUM: { CONFIRM: 15, DISPATCH: 30 },
  LOW: { CONFIRM: 60, DISPATCH: 120 },
};

export const SLA_BATCH_SIZE = 100;
