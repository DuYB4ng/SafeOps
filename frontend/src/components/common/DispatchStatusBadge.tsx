import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { DispatchStatus } from '@/types/enums';

export const dispatchStatusLabels: Record<DispatchStatus, string> = {
  ASSIGNED: 'Đã giao',
  ACCEPTED: 'Đã chấp nhận',
  EN_ROUTE: 'Đang di chuyển',
  ON_SCENE: 'Đã đến hiện trường',
  DONE: 'Hoàn thành',
  DECLINED: 'Đã từ chối',
  CANCELLED: 'Đã thu hồi',
};

const variants = {
  ASSIGNED: 'assigned',
  ACCEPTED: 'assigned',
  EN_ROUTE: 'processing',
  ON_SCENE: 'processing',
  DONE: 'resolved',
  DECLINED: 'canceled',
  CANCELLED: 'canceled',
} as const;

export function DispatchStatusBadge({
  status,
  className,
}: {
  status: DispatchStatus;
  className?: string;
}) {
  return (
    <Badge variant={variants[status]} className={cn('w-auto max-w-full px-2.5', className)}>
      {dispatchStatusLabels[status]}
    </Badge>
  );
}
