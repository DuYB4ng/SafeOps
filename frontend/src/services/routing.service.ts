import { apiClient } from './auth.service';
import type { RoutingDirections, RoutingStatus } from '@/types/routing';

export interface RoutingDirectionsQuery {
  originLat: number;
  originLng: number;
  destinationLat: number;
  destinationLng: number;
}

export const routingApi = {
  status: (init?: { signal?: AbortSignal }) =>
    apiClient.request<RoutingStatus>('/routing/status', {
      notify: false,
      signal: init?.signal,
    }),

  directions: (query: RoutingDirectionsQuery, init?: { signal?: AbortSignal }) => {
    const params = new URLSearchParams({
      originLat: String(query.originLat),
      originLng: String(query.originLng),
      destinationLat: String(query.destinationLat),
      destinationLng: String(query.destinationLng),
    });
    return apiClient.request<RoutingDirections>(`/routing/directions?${params.toString()}`, {
      notify: false,
      signal: init?.signal,
    });
  },

  trafficTileBlob: (z: number, x: number, y: number, init?: { signal?: AbortSignal }) =>
    apiClient.requestBlob(
      `/routing/traffic-tiles/${encodeURIComponent(String(z))}/${encodeURIComponent(String(x))}/${encodeURIComponent(String(y))}`,
      {
        notify: false,
        signal: init?.signal,
      },
    ),
};
