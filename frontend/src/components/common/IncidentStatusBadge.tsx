import { Badge } from '@/components/ui/badge';
import type { IncidentStatus } from '@/types/enums';

const statusVariants = {
  NEW: 'pending',
  CONFIRMED: 'pending',
  DISPATCHED: 'assigned',
  IN_PROGRESS: 'processing',
  RESOLVED: 'resolved',
  CLOSED: 'resolved',
  CANCELLED: 'canceled',
} as const satisfies Record<IncidentStatus, string>;

export function IncidentStatusBadge({ status, label }: { status: IncidentStatus; label?: string }) {
  return <Badge variant={statusVariants[status]}>{label ?? status}</Badge>;
}
