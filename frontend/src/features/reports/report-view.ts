import type { LiveReport } from '@/types/reports';

export const alertLabels: Record<LiveReport['status'], string> = {
  NEW: 'Chờ xác minh',
  CONFIRMED: 'Đã xác nhận',
  MERGED: 'Đã gộp vào sự cố',
  DISMISSED: 'Đã loại bỏ',
};

export function reportHeading(description: string) {
  const firstLine = description.split('\n', 1)[0];
  return firstLine.length > 200 ? `${firstLine.slice(0, 197)}…` : firstLine;
}
