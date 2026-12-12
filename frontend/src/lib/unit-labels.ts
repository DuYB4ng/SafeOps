import type { UnitType } from '@/types/enums';

export const UNIT_STATUS_LABELS = {
  AVAILABLE: 'Sẵn sàng',
  BUSY: 'Đang làm nhiệm vụ',
  OFFLINE: 'Ngoài ca',
};

export const ALL_UNIT_TYPES: readonly UnitType[] = [
  'SECURITY',
  'FIRE_FIGHTING',
  'MEDICAL',
  'TECHNICAL',
];

export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  SECURITY: 'An ninh bảo vệ',
  FIRE_FIGHTING: 'PCCC & Cứu hộ',
  MEDICAL: 'Y tế khẩn cấp',
  TECHNICAL: 'Kỹ thuật hạ tầng',
};
