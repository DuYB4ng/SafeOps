import type { GeoPoint } from './geo';

export type PlaceSearchResult = GeoPoint & { id: string; label: string };
