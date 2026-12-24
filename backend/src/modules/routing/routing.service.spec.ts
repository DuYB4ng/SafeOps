import {
  BadRequestException,
  HttpException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { classifyCongestion, RoutingService } from './routing.service';

describe('RoutingService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function createService(apiKey?: string, timeoutMs = 5000): RoutingService {
    const values: Record<string, unknown> = {
      TOMTOM_API_KEY: apiKey,
      TOMTOM_TIMEOUT_MS: timeoutMs,
    };
    const config = {
      get: jest.fn((key: string) => values[key]),
    } as unknown as ConfigService;
    return new RoutingService(config);
  }

  describe('classifyCongestion', () => {
    it('classifies CLEAR, MODERATE, and HEAVY thresholds deterministically', () => {
      expect(classifyCongestion(25, 400)).toBe('CLEAR');
      expect(classifyCongestion(65, 500)).toBe('MODERATE');
      expect(classifyCongestion(45, 200)).toBe('MODERATE');
      expect(classifyCongestion(300, 1000)).toBe('HEAVY');
      expect(classifyCongestion(120, 200)).toBe('HEAVY');
    });
  });

  describe('getStatus', () => {
    it('reports disabled when TOMTOM_API_KEY is empty or missing', () => {
      expect(createService(undefined).getStatus()).toEqual({
        provider: 'TOMTOM',
        enabled: false,
      });
      expect(createService('   ').getStatus()).toEqual({
        provider: 'TOMTOM',
        enabled: false,
      });
    });

    it('reports enabled when TOMTOM_API_KEY is configured', () => {
      expect(createService('secret-tomtom-key').getStatus()).toEqual({
        provider: 'TOMTOM',
        enabled: true,
      });
    });
  });

  describe('getDirections', () => {
    const validQuery = {
      originLat: 10.7625,
      originLng: 106.66,
      destinationLat: 10.775,
      destinationLng: 106.672,
    };

    it('rejects origin and destination closer than 10m with 422 INVALID_ROUTE_POINTS', async () => {
      const service = createService('secret-tomtom-key');
      await expect(
        service.getDirections({
          originLat: 10.7625,
          originLng: 106.66,
          destinationLat: 10.76252,
          destinationLng: 106.66002,
        }),
      ).rejects.toMatchObject({
        response: { code: 'INVALID_ROUTE_POINTS' },
      });
      await expect(
        service.getDirections({
          originLat: 10.7625,
          originLng: 106.66,
          destinationLat: 10.76252,
          destinationLng: 106.66002,
        }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('fails closed with 503 TRAFFIC_ROUTING_UNAVAILABLE when TOMTOM_API_KEY is missing', async () => {
      const service = createService(undefined);
      await expect(service.getDirections(validQuery)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      await expect(service.getDirections(validQuery)).rejects.toMatchObject({
        response: { code: 'TRAFFIC_ROUTING_UNAVAILABLE' },
      });
    });

    it('parses TomTom route geometry, normalizes UTC timestamps, and caches repeated queries', async () => {
      const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            routes: [
              {
                summary: {
                  lengthInMeters: 3420.4,
                  travelTimeInSeconds: 540,
                  trafficDelayInSeconds: 150,
                  noTrafficTravelTimeInSeconds: 390,
                  departureTime: '2026-12-24T11:50:00+07:00',
                  arrivalTime: '2026-12-24T11:59:00+07:00',
                },
                legs: [
                  {
                    points: [
                      { latitude: 10.7625, longitude: 106.66 },
                      { latitude: 10.768, longitude: 106.666 },
                    ],
                  },
                  {
                    points: [
                      { latitude: 10.768, longitude: 106.666 },
                      { latitude: 10.775, longitude: 106.672 },
                    ],
                  },
                ],
              },
            ],
          }),
      } as unknown as Response);

      const service = createService('secret-tomtom-key');
      const first = await service.getDirections(validQuery);
      const second = await service.getDirections(validQuery);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(first).toEqual({
        provider: 'TOMTOM',
        distanceMeters: 3420,
        travelTimeSeconds: 540,
        noTrafficTravelTimeSeconds: 390,
        trafficDelaySeconds: 150,
        congestionLevel: 'MODERATE',
        departureTime: '2026-12-24T04:50:00.000Z',
        arrivalTime: '2026-12-24T04:59:00.000Z',
        coordinates: [
          [10.7625, 106.66],
          [10.768, 106.666],
          [10.775, 106.672],
        ],
      });
      expect(second).toEqual(first);
    });

    it('maps upstream 400 to 422 ROUTE_NOT_FOUND, 429 to RATE_LIMIT_EXCEEDED, and never leaks the API key', async () => {
      const secretKey = 'super-secret-tomtom-key-999';
      const service = createService(secretKey);
      const fetchSpy = jest.spyOn(global, 'fetch');

      fetchSpy.mockResolvedValueOnce({
        ok: false,
        status: 400,
      } as unknown as Response);
      await expect(service.getDirections(validQuery)).rejects.toMatchObject({
        response: { code: 'ROUTE_NOT_FOUND' },
      });

      fetchSpy.mockResolvedValue({
        ok: false,
        status: 429,
      } as unknown as Response);
      await expect(service.getDirections(validQuery)).rejects.toBeInstanceOf(HttpException);
      await expect(service.getDirections(validQuery)).rejects.toMatchObject({
        status: 429,
        response: { code: 'RATE_LIMIT_EXCEEDED' },
      });

      fetchSpy.mockRejectedValueOnce(
        new Error(`connect ETIMEDOUT https://api.tomtom.com?key=${secretKey}`),
      );
      try {
        await service.getDirections(validQuery);
        fail('Expected getDirections to throw');
      } catch (err) {
        const serialized = JSON.stringify(err);
        expect(serialized).not.toContain(secretKey);
      }
    });
  });

  describe('getTrafficTile', () => {
    it('validates x/y tile coordinates against zoom level 2^z', async () => {
      const service = createService('secret-tomtom-key');
      await expect(service.getTrafficTile(6, 64, 10)).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.getTrafficTile(6, 10, 64)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('returns and caches PNG buffer from TomTom Traffic Flow', async () => {
      const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        headers: { get: () => 'image/png' },
        arrayBuffer: () => Promise.resolve(pngBytes.buffer),
      } as unknown as Response);

      const service = createService('secret-tomtom-key');
      const tile1 = await service.getTrafficTile(15, 26089, 15389);
      const tile2 = await service.getTrafficTile(15, 26089, 15389);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(Buffer.isBuffer(tile1)).toBe(true);
      expect(tile1.length).toBe(pngBytes.byteLength);
      expect(tile2).toBe(tile1);
    });
  });
});
