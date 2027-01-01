import { z } from 'zod';
import type { GeoPoint } from '@/types/geo';
import type { PlaceSearchResult } from '@/types/places';

export const placeSearchEndpoint =
  process.env.NEXT_PUBLIC_PLACE_SEARCH_URL || 'https://photon.komoot.io/api/';

export const placeReverseEndpoint =
  process.env.NEXT_PUBLIC_PLACE_REVERSE_URL ||
  new URL('../reverse', `${placeSearchEndpoint.replace(/\/$/, '')}/`).href;

const featureSchema = z.object({
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
  properties: z.object({
    name: z.string().optional(),
    housenumber: z.string().optional(),
    street: z.string().optional(),
    district: z.string().optional(),
    city: z.string().optional(),
    county: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
  }),
});

export async function searchPlaces(
  query: string,
  center: GeoPoint | null,
  signal: AbortSignal,
): Promise<PlaceSearchResult[]> {
  const url = new URL(placeSearchEndpoint);
  url.searchParams.set('q', query.trim());
  url.searchParams.set('limit', '5');
  url.searchParams.set('lat', String(center?.latitude ?? 10.7625));
  url.searchParams.set('lon', String(center?.longitude ?? 106.66));
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    credentials: 'omit',
  });
  if (!response.ok) throw new Error('Không tìm được địa điểm lúc này. Vui lòng thử lại.');
  return readPlaces(await response.json());
}

function normalizeVietnameseAddress(raw: string): string {
  return raw
    .replace(/\bTP\.?\s*HCM\b/gi, 'Hồ Chí Minh')
    .replace(/\bTP\.?\s+Hồ\s+Chí\s+Minh\b/gi, 'Hồ Chí Minh')
    .replace(/\bTp\.?\s+/gi, 'Thành phố ')
    .replace(/\bQ\.\s*(\d+)\b/gi, 'Quận $1')
    .replace(/\bP\.\s*(\d+)\b/gi, 'Phường $1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildVietnameseSearchCandidates(rawQuery: string): string[] {
  const exact = rawQuery.trim();
  if (!exact) return [];
  const normalized = normalizeVietnameseAddress(exact);
  const candidates = [exact, normalized];

  const parts = normalized
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length >= 3) {
    // Bỏ qua tên phường/xã trung gian (ví dụ phường mới sáp nhập chưa kịp cập nhật trên OSM).
    candidates.push(`${parts[0]}, ${parts[parts.length - 1]}`);
  }

  const streetWithoutHouse = parts[0]?.replace(/^\d+[A-Za-z0-9/-]*\s+/, '').trim();
  if (streetWithoutHouse && streetWithoutHouse !== parts[0] && streetWithoutHouse.length >= 4) {
    candidates.push(
      parts.length >= 2 ? `${streetWithoutHouse}, ${parts[parts.length - 1]}` : streetWithoutHouse,
    );
  }

  return [...new Set(candidates.filter((item) => item.length >= 3))];
}

export async function searchPlacesSmart(
  query: string,
  center: GeoPoint | null,
  signal: AbortSignal,
): Promise<PlaceSearchResult[]> {
  const candidates = buildVietnameseSearchCandidates(query);
  for (const candidate of candidates) {
    if (signal.aborted) {
      throw signal.reason instanceof Error
        ? signal.reason
        : new DOMException('Aborted', 'AbortError');
    }
    const matches = await searchPlaces(candidate, center, signal);
    if (matches.length > 0) return matches;
  }
  return [];
}

export async function reversePlaces(
  point: GeoPoint,
  signal: AbortSignal,
): Promise<PlaceSearchResult[]> {
  const url = new URL(placeReverseEndpoint);
  url.searchParams.set('lat', String(point.latitude));
  url.searchParams.set('lon', String(point.longitude));
  url.searchParams.set('limit', '3');
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    credentials: 'omit',
  });
  if (!response.ok) throw new Error('Chưa tra được địa chỉ. Bạn có thể thử lại hoặc nhập địa chỉ.');
  return readPlaces(await response.json());
}

function readPlaces(input: unknown): PlaceSearchResult[] {
  const payload = z.object({ features: z.array(z.unknown()) }).safeParse(input);
  if (!payload.success) throw new Error('Dữ liệu địa điểm không hợp lệ. Vui lòng thử lại.');
  const results: PlaceSearchResult[] = [];
  const seen = new Set<string>();
  for (const raw of payload.data.features) {
    const feature = featureSchema.safeParse(raw);
    if (!feature.success) continue;
    const { properties: p, geometry } = feature.data;
    const label = [
      ...new Set(
        [
          p.name,
          [p.housenumber, p.street].filter(Boolean).join(' '),
          p.district,
          p.city,
          p.county,
          p.state,
          p.country,
        ].filter(Boolean),
      ),
    ].join(', ');
    if (!label) continue;
    const [longitude, latitude] = geometry.coordinates;
    const id = `${latitude}:${longitude}:${label}`;
    if (seen.has(id)) continue;
    seen.add(id);
    results.push({
      id,
      label,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
    });
    if (results.length === 5) break;
  }
  return results;
}
