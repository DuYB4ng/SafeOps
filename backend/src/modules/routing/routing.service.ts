import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { haversineDistanceMeters } from '../../common/utils/geo.util';
import type { RoutingDirectionsQueryDto } from './dto/routing.dto';

export type CongestionLevel = 'CLEAR' | 'MODERATE' | 'HEAVY';

export interface RoutingStatusResult {
  provider: 'TOMTOM';
  enabled: boolean;
}

export interface RoutingDirectionsResult {
  provider: 'TOMTOM';
  distanceMeters: number;
  travelTimeSeconds: number;
  noTrafficTravelTimeSeconds: number;
  trafficDelaySeconds: number;
  congestionLevel: CongestionLevel;
  departureTime: string;
  arrivalTime: string;
  coordinates: [number, number][];
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface TomTomRouteResponse {
  routes?: Array<{
    summary?: {
      lengthInMeters?: unknown;
      travelTimeInSeconds?: unknown;
      trafficDelayInSeconds?: unknown;
      noTrafficTravelTimeInSeconds?: unknown;
      departureTime?: unknown;
      arrivalTime?: unknown;
    };
    legs?: Array<{
      points?: Array<{
        latitude?: unknown;
        longitude?: unknown;
      }>;
    }>;
  }>;
}

const DIRECTIONS_CACHE_TTL_MS = 45_000;
const DIRECTIONS_CACHE_MAX = 200;
const TILE_CACHE_TTL_MS = 60_000;
const TILE_CACHE_MAX = 500;
const MIN_ROUTE_DISTANCE_METERS = 10;

export function classifyCongestion(
  trafficDelaySeconds: number,
  noTrafficTravelTimeSeconds: number,
): CongestionLevel {
  const ratio =
    noTrafficTravelTimeSeconds > 0 ? trafficDelaySeconds / noTrafficTravelTimeSeconds : 0;
  if (trafficDelaySeconds >= 300 || ratio >= 0.5) return 'HEAVY';
  if (trafficDelaySeconds >= 60 || ratio >= 0.2) return 'MODERATE';
  return 'CLEAR';
}

@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);
  private readonly apiKey: string | undefined;
  private readonly timeoutMs: number;
  private readonly directionsCache = new Map<string, CacheEntry<RoutingDirectionsResult>>();
  private readonly tileCache = new Map<string, CacheEntry<Buffer>>();

  constructor(private readonly config: ConfigService) {
    const rawKey = this.config.get<string>('TOMTOM_API_KEY')?.trim();
    this.apiKey = rawKey ? rawKey : undefined;
    this.timeoutMs = this.config.get<number>('TOMTOM_TIMEOUT_MS') ?? 8000;
  }

  getStatus(): RoutingStatusResult {
    return {
      provider: 'TOMTOM',
      enabled: Boolean(this.apiKey),
    };
  }

  async getDirections(query: RoutingDirectionsQueryDto): Promise<RoutingDirectionsResult> {
    const straightMeters = haversineDistanceMeters(
      { latitude: query.originLat, longitude: query.originLng },
      { latitude: query.destinationLat, longitude: query.destinationLng },
    );
    if (straightMeters < MIN_ROUTE_DISTANCE_METERS) {
      throw new UnprocessableEntityException({
        code: 'INVALID_ROUTE_POINTS',
        message: 'Điểm xuất phát và điểm đích quá gần nhau (< 10m), không cần tính lộ trình.',
      });
    }

    const apiKey = this.requireApiKey();
    const cacheKey = [
      query.originLat.toFixed(5),
      query.originLng.toFixed(5),
      query.destinationLat.toFixed(5),
      query.destinationLng.toFixed(5),
    ].join(':');

    const cached = this.readCache(this.directionsCache, cacheKey);
    if (cached) return cached;

    const url = new URL(
      `https://api.tomtom.com/routing/1/calculateRoute/${query.originLat},${query.originLng}:${query.destinationLat},${query.destinationLng}/json`,
    );
    url.searchParams.set('key', apiKey);
    url.searchParams.set('traffic', 'true');
    url.searchParams.set('travelMode', 'car');
    url.searchParams.set('routeType', 'fastest');
    url.searchParams.set('computeTravelTimeFor', 'all');

    const startedAt = performance.now();
    let response: Response;
    try {
      response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      this.logUpstreamFailure('calculateRoute', startedAt, {
        errorCode:
          error instanceof Error && error.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      });
      throw this.unavailable();
    }

    if (!response.ok) {
      if (response.status === 400) {
        throw new UnprocessableEntityException({
          code: 'ROUTE_NOT_FOUND',
          message: 'Không tìm thấy tuyến đường bộ khả dụng giữa điểm xuất phát và điểm đích.',
        });
      }
      this.logUpstreamFailure('calculateRoute', startedAt, { statusCode: response.status });
      if (response.status === 429) {
        throw this.rateLimited();
      }
      throw this.unavailable();
    }

    let payload: TomTomRouteResponse;
    try {
      payload = (await response.json()) as TomTomRouteResponse;
    } catch {
      this.logUpstreamFailure('calculateRoute', startedAt, { errorCode: 'INVALID_UPSTREAM_BODY' });
      throw this.unavailable();
    }

    const route = payload?.routes?.[0];
    const summary = route?.summary;
    const coordinates = this.extractCoordinates(route?.legs);

    if (
      !summary ||
      typeof summary.lengthInMeters !== 'number' ||
      typeof summary.travelTimeInSeconds !== 'number' ||
      coordinates.length < 2
    ) {
      throw new UnprocessableEntityException({
        code: 'ROUTE_NOT_FOUND',
        message: 'Không tìm thấy tuyến đường bộ khả dụng giữa điểm xuất phát và điểm đích.',
      });
    }

    const distanceMeters = Math.max(0, Math.round(summary.lengthInMeters));
    const travelTimeSeconds = Math.max(0, Math.round(summary.travelTimeInSeconds));
    const rawDelay =
      typeof summary.trafficDelayInSeconds === 'number' ? summary.trafficDelayInSeconds : 0;
    const trafficDelaySeconds = Math.max(0, Math.round(rawDelay));
    const noTrafficTravelTimeSeconds =
      typeof summary.noTrafficTravelTimeInSeconds === 'number' &&
      summary.noTrafficTravelTimeInSeconds >= 0
        ? Math.round(summary.noTrafficTravelTimeInSeconds)
        : Math.max(0, travelTimeSeconds - trafficDelaySeconds);

    const nowMs = Date.now();
    const departureTime = this.toIsoUtc(summary.departureTime, nowMs);
    const arrivalTime = this.toIsoUtc(summary.arrivalTime, nowMs + travelTimeSeconds * 1000);

    const result: RoutingDirectionsResult = {
      provider: 'TOMTOM',
      distanceMeters,
      travelTimeSeconds,
      noTrafficTravelTimeSeconds,
      trafficDelaySeconds,
      congestionLevel: classifyCongestion(trafficDelaySeconds, noTrafficTravelTimeSeconds),
      departureTime,
      arrivalTime,
      coordinates,
    };

    this.writeCache(
      this.directionsCache,
      cacheKey,
      result,
      DIRECTIONS_CACHE_TTL_MS,
      DIRECTIONS_CACHE_MAX,
    );
    return result;
  }

  async getTrafficTile(z: number, x: number, y: number): Promise<Buffer> {
    const maxTileIndex = 2 ** z;
    if (x < 0 || x >= maxTileIndex || y < 0 || y >= maxTileIndex) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'Tọa độ ô bản đồ (z/x/y) nằm ngoài phạm vi hợp lệ.',
      });
    }

    const apiKey = this.requireApiKey();
    const cacheKey = `${z}:${x}:${y}`;
    const cached = this.readCache(this.tileCache, cacheKey);
    if (cached) return cached;

    const url = new URL(
      `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/${z}/${x}/${y}.png`,
    );
    url.searchParams.set('key', apiKey);
    url.searchParams.set('tileSize', '256');

    const startedAt = performance.now();
    let response: Response;
    try {
      response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'image/png' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      this.logUpstreamFailure('getTrafficTile', startedAt, {
        errorCode:
          error instanceof Error && error.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      });
      throw this.unavailable();
    }

    if (!response.ok) {
      this.logUpstreamFailure('getTrafficTile', startedAt, { statusCode: response.status });
      if (response.status === 429) {
        throw this.rateLimited();
      }
      throw this.unavailable();
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('image/png')) {
      this.logUpstreamFailure('getTrafficTile', startedAt, {
        errorCode: 'INVALID_UPSTREAM_CONTENT_TYPE',
      });
      throw this.unavailable();
    }

    let bytes: ArrayBuffer;
    try {
      bytes = await response.arrayBuffer();
    } catch {
      this.logUpstreamFailure('getTrafficTile', startedAt, {
        errorCode: 'UPSTREAM_BODY_READ_FAILED',
      });
      throw this.unavailable();
    }
    const buffer = Buffer.from(bytes);
    if (buffer.length === 0) {
      this.logUpstreamFailure('getTrafficTile', startedAt, { errorCode: 'EMPTY_UPSTREAM_BODY' });
      throw this.unavailable();
    }

    this.writeCache(this.tileCache, cacheKey, buffer, TILE_CACHE_TTL_MS, TILE_CACHE_MAX);
    return buffer;
  }

  private logUpstreamFailure(
    operation: 'calculateRoute' | 'getTrafficTile',
    startedAt: number,
    failure: { statusCode: number } | { errorCode: string },
  ): void {
    this.logger.warn(
      {
        provider: 'TomTom',
        operation,
        durationMs: Math.round(performance.now() - startedAt),
        ...failure,
      },
      'External service request failed',
    );
  }

  private requireApiKey(): string {
    if (!this.apiKey) {
      throw this.unavailable();
    }
    return this.apiKey;
  }

  private unavailable(): ServiceUnavailableException {
    return new ServiceUnavailableException({
      code: 'TRAFFIC_ROUTING_UNAVAILABLE',
      message:
        'Dịch vụ dẫn đường và giao thông thời gian thực chưa được cấu hình hoặc tạm gián đoạn.',
    });
  }

  private rateLimited(): HttpException {
    return new HttpException(
      {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Yêu cầu dẫn đường gửi quá nhanh. Vui lòng thử lại sau ít giây.',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private extractCoordinates(
    legs: NonNullable<TomTomRouteResponse['routes']>[number]['legs'],
  ): [number, number][] {
    const coords: [number, number][] = [];
    for (const leg of legs ?? []) {
      for (const point of leg.points ?? []) {
        if (
          typeof point.latitude === 'number' &&
          Number.isFinite(point.latitude) &&
          typeof point.longitude === 'number' &&
          Number.isFinite(point.longitude)
        ) {
          const prev = coords[coords.length - 1];
          if (!prev || prev[0] !== point.latitude || prev[1] !== point.longitude) {
            coords.push([point.latitude, point.longitude]);
          }
        }
      }
    }
    return coords;
  }

  private toIsoUtc(raw: unknown, fallbackMs: number): string {
    if (typeof raw === 'string') {
      const parsed = Date.parse(raw);
      if (!Number.isNaN(parsed)) {
        return new Date(parsed).toISOString();
      }
    }
    return new Date(fallbackMs).toISOString();
  }

  private readCache<T>(store: Map<string, CacheEntry<T>>, key: string): T | undefined {
    const entry = store.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  private writeCache<T>(
    store: Map<string, CacheEntry<T>>,
    key: string,
    value: T,
    ttlMs: number,
    maxEntries: number,
  ): void {
    if (!store.has(key) && store.size >= maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey !== undefined) {
        store.delete(oldestKey);
      }
    }
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}
