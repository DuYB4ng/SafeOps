import type { IncidentPriority, IncidentStatus } from '@/types/enums';

export const INCIDENT_PRIORITIES: readonly IncidentPriority[] = [
  'CRITICAL',
  'HIGH',
  'MEDIUM',
  'LOW',
];

export const INCIDENT_STATUSES: readonly IncidentStatus[] = [
  'NEW',
  'CONFIRMED',
  'DISPATCHED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'CANCELLED',
];

export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  NEW: 'Mới tạo',
  CONFIRMED: 'Đã xác nhận',
  DISPATCHED: 'Đã điều phối',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã hủy',
};

export const INCIDENT_PRIORITY_LABELS: Record<IncidentPriority, string> = {
  CRITICAL: 'Nguy cấp',
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};
