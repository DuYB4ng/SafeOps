'use client';

import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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

export interface TaskRouteNavigationHandle {
  activateAutoNavigation: () => void;
}

export interface TaskRouteNavigationProps {
  unitId?: string | null;
  incidentCode: string;
  latitude: number;
  longitude: number;
  locationDescription?: string | null;
}

export const TaskRouteNavigation = forwardRef<TaskRouteNavigationHandle, TaskRouteNavigationProps>(
  function TaskRouteNavigation(
    { unitId, incidentCode, latitude, longitude, locationDescription },
    ref,
  ) {
    const queryClient = useQueryClient();
    const sectionRef = useRef<HTMLDivElement>(null);
    const [originMode, setOriginMode] = useState<'none' | 'gps' | 'unit'>('none');
    const [isExpanded, setIsExpanded] = useState(false);
    const [gpsPoint, setGpsPoint] = useState<{ latitude: number; longitude: number } | null>(null);
    const [gpsPending, setGpsPending] = useState(false);
    const [gpsError, setGpsError] = useState<string | null>(null);
    const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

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

    function scrollToMap() {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      sectionRef.current?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }

    async function fallbackToUnitOrigin(deniedPermission: boolean) {
      if (unitId) {
        try {
          const unit = await queryClient.ensureQueryData({
            queryKey: queryKeys.units.detail(unitId),
            queryFn: ({ signal }) => unitsApi.detail(unitId, { signal, notify: false }),
          });
          if (typeof unit.latitude === 'number' && typeof unit.longitude === 'number') {
            setGpsError(null);
            setFallbackNotice(
              deniedPermission
                ? `Thiết bị từ chối quyền GPS — đã tự động dẫn đường từ vị trí đơn vị (${unit.name}).`
                : `Không lấy được tọa độ GPS — đã tự động dẫn đường từ vị trí đơn vị (${unit.name}).`,
            );
            setOriginMode('unit');
            return;
          }
        } catch {
          // Ignore unit lookup error here and show actionable GPS guidance below.
        }
      }
      setFallbackNotice(null);
      setGpsError(
        deniedPermission
          ? 'Thiết bị đã từ chối quyền truy cập GPS và đơn vị chưa có tọa độ ca trực. Bạn có thể chuyển qua Google Maps bên dưới để dẫn đường.'
          : 'Không lấy được tọa độ GPS hiện tại và đơn vị chưa có tọa độ ca trực. Bạn có thể chuyển qua Google Maps bên dưới để dẫn đường.',
      );
    }

    function requestGpsRoute(options?: { fallbackToUnit?: boolean; timeoutMs?: number }) {
      const shouldFallbackToUnit = Boolean(options?.fallbackToUnit);
      setGpsError(null);
      setFallbackNotice(null);
      setIsExpanded(true);

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        if (shouldFallbackToUnit) {
          void fallbackToUnitOrigin(false);
        } else {
          setGpsError('Trình duyệt hoặc thiết bị không hỗ trợ định vị GPS.');
        }
        return;
      }

      setGpsPending(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setGpsPending(false);
          setFallbackNotice(null);
          setGpsPoint({
            latitude: Number(position.coords.latitude.toFixed(6)),
            longitude: Number(position.coords.longitude.toFixed(6)),
          });
          setOriginMode('gps');
        },
        (err) => {
          setGpsPending(false);
          if (shouldFallbackToUnit) {
            void fallbackToUnitOrigin(err.code === 1);
            return;
          }
          setGpsError(
            err.code === 1
              ? 'Thiết bị đã từ chối quyền truy cập GPS. Hãy bật quyền vị trí hoặc dùng vị trí đơn vị.'
              : 'Không lấy được tọa độ GPS hiện tại. Vui lòng thử lại.',
          );
        },
        {
          enableHighAccuracy: true,
          timeout: options?.timeoutMs ?? 10000,
          maximumAge: 15000,
        },
      );
    }

    useImperativeHandle(ref, () => ({
      activateAutoNavigation() {
        setIsExpanded(true);
        scrollToMap();
        if (originMode !== 'none') return;
        requestGpsRoute({ fallbackToUnit: true, timeoutMs: 6000 });
      },
    }));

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
      <div ref={sectionRef} className="grid min-w-0 scroll-mt-20 gap-3">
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
          expanded={isExpanded}
          onToggleExpanded={() => setIsExpanded((prev) => !prev)}
        />

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={originMode === 'gps' ? 'default' : 'outline'}
            className="min-h-10 flex-1 sm:flex-initial"
            disabled={gpsPending}
            onClick={() => requestGpsRoute()}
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
                setFallbackNotice(null);
                setIsExpanded(true);
                setOriginMode('unit');
              }}
            >
              <Navigation className="size-4" aria-hidden="true" />
              Lộ trình từ đơn vị ({unitData.name})
            </Button>
          )}
        </div>

        {unitData && !hasUnitCoordinates && originMode === 'none' && !gpsError && (
          <p className="text-xs text-muted-foreground">
            Đơn vị {unitData.name} chưa cập nhật tọa độ ca trực — hãy bấm &ldquo;Dẫn đường từ GPS
            hiện tại&rdquo; để tính đường tới hiện trường.
          </p>
        )}

        {fallbackNotice && (
          <p
            role="status"
            className="rounded-lg border border-primary/25 bg-primary/5 p-2.5 text-xs text-muted-foreground"
          >
            {fallbackNotice}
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
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setOriginMode('none');
                  setFallbackNotice(null);
                  setIsExpanded(false);
                }}
              >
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
                onClick={() => {
                  setOriginMode('none');
                  setFallbackNotice(null);
                  setIsExpanded(false);
                }}
              >
                <X className="size-3" aria-hidden="true" />
                Ẩn lộ trình
              </Button>
            </div>
          </div>
        )}

        <div
          className={
            isExpanded || activeOrigin
              ? 'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 transition-colors'
              : 'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3 transition-colors'
          }
          data-testid="responder-google-maps-handoff"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-foreground">Chuyển qua Google Maps</p>
            <p className="break-words text-[11px] text-muted-foreground">
              {activeOrigin
                ? `Mở chỉ đường từng chặng từ ${activeOrigin.label} tới hiện trường #${incidentCode}.`
                : `Mở chỉ đường từng chặng trên Google Maps tới hiện trường #${incidentCode}.`}
            </p>
          </div>
          <Button
            asChild
            size="sm"
            variant={activeOrigin ? 'default' : 'outline'}
            className="min-h-9 shrink-0"
          >
            <a href={googleMapsHref} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" aria-hidden="true" />
              Mở Google Maps
            </a>
          </Button>
        </div>
      </div>
    );
  },
);
