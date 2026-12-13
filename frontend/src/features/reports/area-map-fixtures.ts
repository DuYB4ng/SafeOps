import type { GeoPoint } from '@/types/geo';
import type { IncidentPriority, IncidentStatus } from '@/types/enums';
import type { ReportCategory } from '@/types/reports';

// Fictional scenarios for the optional demo layer; never presented as real alerts.
export type AreaMapExample = GeoPoint & {
  id: string;
  title: string;
  category: ReportCategory;
  priority: IncidentPriority;
  status: IncidentStatus;
  note: string;
};

export const areaMapExamples: readonly AreaMapExample[] = [
  {
    id: 'area-demo-1',
    title: 'Minh họa: Kiểm tra thiết bị điện',
    category: 'INFRASTRUCTURE',
    priority: 'MEDIUM',
    status: 'IN_PROGRESS',
    latitude: 10.8051,
    longitude: 106.7157,
    note: 'Đội kỹ thuật đang kiểm tra trong kịch bản mẫu.',
  },
  {
    id: 'area-demo-2',
    title: 'Minh họa: Khói bất thường',
    category: 'FIRE',
    priority: 'HIGH',
    status: 'CONFIRMED',
    latitude: 10.8035,
    longitude: 106.7175,
    note: 'Tình huống tập huấn, không phải cảnh báo thực tế.',
  },
  {
    id: 'area-demo-3',
    title: 'Minh họa: Hỗ trợ an ninh',
    category: 'SECURITY',
    priority: 'LOW',
    status: 'RESOLVED',
    latitude: 10.8062,
    longitude: 106.7182,
    note: 'Tình huống mẫu đã hoàn tất xử lý.',
  },
  {
    id: 'area-demo-4',
    title: 'Minh họa: Hỗ trợ y tế',
    category: 'MEDICAL',
    priority: 'HIGH',
    status: 'DISPATCHED',
    latitude: 10.8118,
    longitude: 106.7213,
    note: 'Điểm mẫu dùng để thử bộ lọc bán kính.',
  },
];
