import type { GeoPoint } from '@/types/geo';

// Main campus: https://iec.ut.edu.vn/vi/
// Coordinates: https://www.wikidata.org/wiki/Q10829043
export const UTH_MAIN_CAMPUS = {
  id: 'uth',
  name: 'UTH — Cơ sở chính (Võ Oanh)',
  address: 'Số 2 Võ Oanh, TP. Hồ Chí Minh',
  latitude: 10.8046,
  longitude: 106.7165,
} satisfies GeoPoint & { id: string; name: string; address: string };
