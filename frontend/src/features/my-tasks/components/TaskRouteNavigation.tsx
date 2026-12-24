'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, LocateFixed, Navigation, RotateCcw, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { queryKeys } from '@/lib/query-keys';
import { routingApi } from '@/services/routing.service';
import { unitsApi } from '@/services/units.service';
import type { CongestionLevel } from '@/types/routing';
import type { TaskRoutePoint } from './TaskRouteMapClient';

const TaskRouteMapClient = dynamic(() => import('./TaskRouteMapClient'), {
  ssr: false,
  loading: () => (
    <div
      className="flex h-[260px] items-center justify-center rounded-lg border border-border bg-muted text-sm text-muted-foreground"
      role="status"
    >
      Đang tải bản đồ dẫn đường…
    </div>
  ),
});

const CONGESTION_BADGES: Record<
  CongestionLevel,
  { label: string; variant: 'resolved' | 'pending' | 'critical' }
> = {
  CLEAR: { label: 'Thông thoáng', variant: 'resolved' },
  MODERATE: { label: 'Đông xe', variant: 'pending' },
  HEAVY: { label: 'Kẹt xe', variant: 'critical' },
};

function formatRouteDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`;
}

function formatRouteDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `${hours} giờ ${rem} phút` : `${hours} giờ`;
}

export interface TaskRouteNavigationProps {
  unitId?: string | null;
  incidentCode: string;
  latitude: number;
  longitude: number;
  locationDescription?: string | null;
}

export function TaskRouteNavigation({
  unitId,
  incidentCode,
  latitude,
  longitude,
  locationDescription,
}: TaskRouteNavigationProps) {
  const [originMode, setOriginMode] = useState<'none' | 'gps' | 'unit'>('none');
  const [gpsPoint, setGpsPoint] = useState<{ latitude: number; longitude: number } | null>(null);
  const [gpsPending, setGpsPending] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const unitQuery = useQuery({
    queryKey: queryKeys.units.detail(unitId ?? ''),
    queryFn: ({ signal }) => unitsApi.detail(unitId!, { signal, notify: false }),
    enabled: Boolean(unitId),
    retry: false,
  });

  const unitData = unitQuery.data;
  const hasUnitCoordinates =
    typeof unitData?.latitude === 'number' && typeof unitData?.longitude === 'number';

  const activeOrigin: TaskRoutePoint | null =
    originMode === 'gps' && gpsPoint
      ? {
          latitude: gpsPoint.latitude,
          longitude: gpsPoint.longitude,
          label: 'Vị trí GPS thiết bị',
        }
      : originMode === 'unit' && hasUnitCoordinates
        ? {
            latitude: unitData.latitude!,
            longitude: unitData.longitude!,
            label: unitData.name,
          }
        : null;

  const destination: TaskRoutePoint = {
    latitude,
    longitude,
    label: `Hiện trường #${incidentCode}`,
  };

  const routeQuery = useQuery({
    queryKey: queryKeys.routing.directions({
      scope: 'responder-task',
      mode: originMode,
      originLat: activeOrigin?.latitude ?? 0,
      originLng: activeOrigin?.longitude ?? 0,
      destinationLat: latitude,
      destinationLng: longitude,
    }),
    queryFn: ({ signal }) =>
      routingApi.directions(
        {
          originLat: activeOrigin!.latitude,
          originLng: activeOrigin!.longitude,
          destinationLat: latitude,
          destinationLng: longitude,
        },
        { signal },
      ),
    enabled: Boolean(activeOrigin),
    retry: false,
  });

  function requestGpsRoute() {
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Trình duyệt hoặc thiết bị không hỗ trợ định vị GPS.');
      return;
    }
    setGpsPending(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsPending(false);
        setGpsPoint({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        });
        setOriginMode('gps');
      },
      (err) => {
        setGpsPending(false);
        setGpsError(
          err.code === 1
            ? 'Thiết bị đã từ chối quyền truy cập GPS. Hãy bật quyền vị trí hoặc dùng vị trí đơn vị.'
            : 'Không lấy được tọa độ GPS hiện tại. Vui lòng thử lại.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
    );
  }

  const googleMapsParams = new URLSearchParams({
    api: '1',
    destination: `${latitude},${longitude}`,
    travelmode: 'driving',
  });
  if (activeOrigin) {
    googleMapsParams.set('origin', `${activeOrigin.latitude},${activeOrigin.longitude}`);
  }
  const googleMapsHref = `https://www.google.com/maps/dir/?${googleMapsParams.toString()}`;

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">Vị trí hiện trường &amp; Dẫn đường</h2>
        <span className="font-mono text-xs text-muted-foreground">
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </span>
      </div>

      {locationDescription && <p className="break-words text-sm">{locationDescription}</p>}

      <TaskRouteMapClient
        destination={destination}
        origin={activeOrigin}
        directions={activeOrigin ? (routeQuery.data ?? null) : null}
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={originMode === 'gps' ? 'default' : 'outline'}
          className="min-h-10 flex-1 sm:flex-initial"
          disabled={gpsPending}
          onClick={requestGpsRoute}
        >
          <LocateFixed className="size-4" aria-hidden="true" />
          {gpsPending ? 'Đang lấy GPS…' : 'Dẫn đường từ GPS hiện tại'}
        </Button>

        {hasUnitCoordinates && (
          <Button
            type="button"
            size="sm"
            variant={originMode === 'unit' ? 'default' : 'outline'}
            className="min-h-10 flex-1 sm:flex-initial"
            onClick={() => {
              setGpsError(null);
              setOriginMode('unit');
            }}
          >
            <Navigation className="size-4" aria-hidden="true" />
            Lộ trình từ đơn vị ({unitData.name})
          </Button>
        )}

        <Button asChild size="sm" variant="outline" className="min-h-10 flex-1 sm:flex-initial">
          <a href={googleMapsHref} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden="true" />
            Mở Google Maps
          </a>
        </Button>
      </div>

      {unitData && !hasUnitCoordinates && originMode === 'none' && (
        <p className="text-xs text-muted-foreground">
          Đơn vị {unitData.name} chưa cập nhật tọa độ ca trực — hãy bấm &ldquo;Dẫn đường từ GPS hiện
          tại&rdquo; để tính đường tới hiện trường.
        </p>
      )}

      {gpsError && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive"
        >
          {gpsError}
        </p>
      )}

      {activeOrigin && routeQuery.isFetching && (
        <p role="status" className="text-xs text-muted-foreground">
          Đang tính lộ trình giao thông thời gian thực từ {activeOrigin.label}…
        </p>
      )}

      {activeOrigin && routeQuery.isError && !routeQuery.isFetching && (
        <div
          role="alert"
          className="grid gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <p>{routeQuery.error.message}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void routeQuery.refetch()}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Thử lại
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setOriginMode('none')}>
              Đóng lộ trình
            </Button>
          </div>
        </div>
      )}

      {activeOrigin && routeQuery.data && !routeQuery.isFetching && !routeQuery.isError && (
        <div
          className="grid gap-2.5 rounded-lg border border-primary/25 bg-primary/5 p-3"
          data-testid="responder-live-route-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-xs font-semibold">
              {activeOrigin.label} → Hiện trường #{incidentCode}
            </strong>
            <Badge
              variant={CONGESTION_BADGES[routeQuery.data.congestionLevel].variant}
              className="w-auto px-2"
            >
              {CONGESTION_BADGES[routeQuery.data.congestionLevel].label}
            </Badge>
          </div>

          <dl className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <dt className="text-[11px] text-muted-foreground">Quãng đường</dt>
              <dd className="font-semibold">
                {formatRouteDistance(routeQuery.data.distanceMeters)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">ETA thực tế</dt>
              <dd className="font-semibold">
                {formatRouteDuration(routeQuery.data.travelTimeSeconds)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Trễ giao thông</dt>
              <dd className="font-semibold">
                {routeQuery.data.trafficDelaySeconds >= 60
                  ? `+${Math.round(routeQuery.data.trafficDelaySeconds / 60)} phút`
                  : 'Không đáng kể'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => void routeQuery.refetch()}
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              Làm mới ETA
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => setOriginMode('none')}
            >
              <X className="size-3" aria-hidden="true" />
              Ẩn lộ trình
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
