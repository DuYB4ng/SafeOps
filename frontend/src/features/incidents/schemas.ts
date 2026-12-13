import { z } from 'zod';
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

function hasAtMost7Decimals(val: number): boolean {
  if (!Number.isFinite(val)) return false;
  const parts = String(val).split('.');
  return parts.length < 2 || parts[1].length <= 7;
}

export const createIncidentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tiêu đề sự cố.')
    .max(255, 'Tiêu đề tối đa 255 ký tự.')
    .refine((v) => !v.includes('\u0000'), 'Tiêu đề chứa ký tự không hợp lệ.'),
  description: z
    .string()
    .max(10000, 'Mô tả tối đa 10.000 ký tự.')
    .refine((v) => !v.includes('\u0000'), 'Mô tả chứa ký tự không hợp lệ.'),
  incidentTypeId: z.string().uuid('Vui lòng chọn loại sự cố hợp lệ.'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  latitude: z
    .number({ message: 'Vĩ độ phải là số hợp lệ.' })
    .min(-90, 'Vĩ độ phải nằm trong khoảng -90 đến 90.')
    .max(90, 'Vĩ độ phải nằm trong khoảng -90 đến 90.')
    .refine(hasAtMost7Decimals, 'Vĩ độ tối đa 7 chữ số thập phân.'),
  longitude: z
    .number({ message: 'Kinh độ phải là số hợp lệ.' })
    .min(-180, 'Kinh độ phải nằm trong khoảng -180 đến 180.')
    .max(180, 'Kinh độ phải nằm trong khoảng -180 đến 180.')
    .refine(hasAtMost7Decimals, 'Kinh độ tối đa 7 chữ số thập phân.'),
  locationDescription: z
    .string()
    .trim()
    .max(500, 'Mô tả vị trí tối đa 500 ký tự.')
    .refine((v) => !v.includes('\u0000'), 'Mô tả vị trí chứa ký tự không hợp lệ.'),
});

export const editIncidentSchema = createIncidentSchema.omit({ priority: true });

export const changePrioritySchema = z.object({
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  reason: z
    .string()
    .trim()
    .min(3, 'Vui lòng nhập lý do đổi mức ưu tiên ít nhất 3 ký tự.')
    .max(10000, 'Lý do tối đa 10.000 ký tự.')
    .refine((v) => !v.includes('\u0000'), 'Lý do chứa ký tự không hợp lệ.'),
});

export const closeIncidentSchema = z.object({
  resolutionNote: z
    .string()
    .trim()
    .min(5, 'Vui lòng nhập kết quả xử lý ít nhất 5 ký tự.')
    .max(10000, 'Kết quả xử lý tối đa 10.000 ký tự.')
    .refine((v) => !v.includes('\u0000'), 'Kết quả xử lý chứa ký tự không hợp lệ.'),
});
