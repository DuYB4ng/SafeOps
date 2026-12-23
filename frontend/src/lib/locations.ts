import type { GeoPoint } from '@/types/geo';

// Initial map viewport only; never an automatically selected incident location.
export const DEFAULT_MAP_CENTER = {
  latitude: 10.7625,
  longitude: 106.66,
} satisfies GeoPoint;
