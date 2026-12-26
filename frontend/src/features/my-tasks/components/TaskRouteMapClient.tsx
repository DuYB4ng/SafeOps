'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Activity, Maximize2, Minimize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { routingApi } from '@/services/routing.service';
import type { CongestionLevel, RoutingDirections } from '@/types/routing';

type StreetSource = 'osm' | 'esri';

type TrafficTileElement = HTMLImageElement & {
  __abort?: AbortController;
  __objectUrl?: string;
};

export interface TaskRoutePoint {
  latitude: number;
  longitude: number;
  label: string;
}

export interface TaskRouteMapClientProps {
  destination: TaskRoutePoint;
  origin?: TaskRoutePoint | null;
  directions?: RoutingDirections | null;
  expanded?: boolean;
  onToggleExpanded?: () => void;
}

const ROUTE_COLORS: Record<CongestionLevel, string> = {
  CLEAR: '#16a34a',
  MODERATE: '#d97706',
  HEAVY: '#dc2626',
};

function createScenePinIcon(color: string, symbol: string) {
  return L.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:9999px;background:${color};color:#fff;border:2.5px solid #fff;font-size:13px;font-weight:700;box-shadow:0 2px 6px rgba(15,23,42,0.4)">${symbol}</span>`,
  });
}

function applyMapViewport(
  map: L.Map,
  view: { bounds: L.LatLngBounds | null; destLat: number; destLng: number },
  animate: boolean,
) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const shouldAnimate = animate && !prefersReducedMotion;
  map.stop();
  if (view.bounds) {
    map.fitBounds(view.bounds, {
      padding: [40, 40],
      maxZoom: 17,
      animate: shouldAnimate,
      duration: shouldAnimate ? 0.45 : undefined,
    });
  } else {
    map.setView([view.destLat, view.destLng], 16, {
      animate: shouldAnimate,
      duration: shouldAnimate ? 0.35 : undefined,
    });
  }
}

export default function TaskRouteMapClient({
  destination,
  origin = null,
  directions = null,
  expanded = false,
  onToggleExpanded,
}: TaskRouteMapClientProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const latestViewRef = useRef<{
    bounds: L.LatLngBounds | null;
    destLat: number;
    destLng: number;
  }>({
    bounds: null,
    destLat: destination.latitude,
    destLng: destination.longitude,
  });
  const [basemap, setBasemap] = useState<'streets' | 'satellite'>('streets');
  const [streetSource, setStreetSource] = useState<StreetSource>('osm');
  const [tileFailed, setTileFailed] = useState(false);
  const [trafficOpen, setTrafficOpen] = useState(false);
  const [trafficError, setTrafficError] = useState<string | null>(null);
  const [trafficRetrySeed, setTrafficRetrySeed] = useState(0);

  const destLat = destination.latitude;
  const destLng = destination.longitude;
  const destLabel = destination.label;
  const originLat = origin?.latitude ?? null;
  const originLng = origin?.longitude ?? null;
  const originLabel = origin?.label ?? '';

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, {
      center: [destLat, destLng],
      zoom: 16,
      minZoom: 6,
      maxZoom: 19,
      zoomControl: true,
      scrollWheelZoom: false,
    });
    mapRef.current = map;
    L.control.scale({ position: 'bottomleft', imperial: false, maxWidth: 100 }).addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(container);
    return () => {
      observer.disconnect();
      map.stop();
      map.remove();
      mapRef.current = null;
    };
    // Initial mount centers on the incident scene; subsequent coordinate updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer =
      basemap === 'streets'
        ? streetSource === 'osm'
          ? L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
              maxZoom: 19,
              attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            })
          : L.tileLayer(
              'https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
              {
                maxZoom: 19,
                attribution:
                  'Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Source: Esri, TomTom, Garmin, OpenStreetMap contributors',
              },
            )
        : L.tileLayer(
            'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            {
              maxZoom: 19,
              attribution:
                'Tiles &copy; <a href="https://doc.arcgis.com/en/data-appliance/2025/maps/world-imagery.htm">Esri</a>',
            },
          );

    let fallbackTriggered = false;
    const onTileError = () => {
      if (basemap === 'streets' && streetSource === 'osm') {
        if (!fallbackTriggered) {
          fallbackTriggered = true;
          setStreetSource('esri');
        }
        return;
      }
      setTileFailed(true);
    };
    const onTileLoad = () => setTileFailed(false);
    layer.on('tileerror', onTileError);
    layer.on('tileload', onTileLoad);
    layer.addTo(map);
    return () => {
      layer.off('tileerror', onTileError);
      layer.off('tileload', onTileLoad);
      map.removeLayer(layer);
    };
  }, [basemap, streetSource]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !trafficOpen) return;

    let cancelled = false;
    const statusAbort = new AbortController();
    const activeTiles = new Set<TrafficTileElement>();
    let gridLayer: L.GridLayer | null = null;

    const cleanupTile = (tile: TrafficTileElement) => {
      tile.__abort?.abort();
      tile.__abort = undefined;
      if (tile.__objectUrl) {
        URL.revokeObjectURL(tile.__objectUrl);
        tile.__objectUrl = undefined;
      }
      activeTiles.delete(tile);
    };

    void routingApi
      .status({ signal: statusAbort.signal })
      .then((status) => {
        if (cancelled) return;
        if (!status.enabled) {
          setTrafficError(
            'Lớp giao thông thời gian thực chưa sẵn sàng (chưa cấu hình TOMTOM_API_KEY).',
          );
          return;
        }
        setTrafficError(null);
        const AuthenticatedTrafficLayer = L.GridLayer.extend({
          createTile(coords: L.Coords, done: L.DoneCallback) {
            const tile = document.createElement('img') as TrafficTileElement;
            tile.alt = '';
            tile.setAttribute('role', 'presentation');
            tile.className = 'leaflet-tile responder-map-traffic-tile';
            const abort = new AbortController();
            tile.__abort = abort;
            activeTiles.add(tile);

            void routingApi
              .trafficTileBlob(coords.z, coords.x, coords.y, { signal: abort.signal })
              .then((blob) => {
                if (abort.signal.aborted || cancelled) return;
                const objectUrl = URL.createObjectURL(blob);
                tile.__objectUrl = objectUrl;
                tile.onload = () => {
                  setTrafficError(null);
                  done(undefined, tile);
                };
                tile.onerror = () => {
                  cleanupTile(tile);
                  done(new Error('Traffic tile decode error'), tile);
                };
                tile.src = objectUrl;
              })
              .catch((error: unknown) => {
                if (abort.signal.aborted || cancelled) return;
                cleanupTile(tile);
                const message =
                  error instanceof Error && error.message
                    ? error.message
                    : 'Không tải được lớp mật độ giao thông.';
                setTrafficError(message);
                done(error instanceof Error ? error : new Error(message), tile);
              });

            return tile;
          },
        }) as unknown as new (options?: L.GridLayerOptions) => L.GridLayer;

        const layer = new AuthenticatedTrafficLayer({
          tileSize: 256,
          minZoom: 6,
          maxZoom: 19,
          opacity: 0.85,
          zIndex: 4,
          className: 'responder-map-traffic-layer',
        });
        layer.on('tileunload', (event: L.TileEvent) => {
          cleanupTile(event.tile as TrafficTileElement);
        });
        layer.addTo(map);
        gridLayer = layer;
      })
      .catch((error: unknown) => {
        if (cancelled || statusAbort.signal.aborted) return;
        setTrafficError(
          error instanceof Error && error.message
            ? error.message
            : 'Không thể kiểm tra dịch vụ giao thông trực tuyến.',
        );
      });

    return () => {
      cancelled = true;
      statusAbort.abort();
      for (const tile of Array.from(activeTiles)) {
        cleanupTile(tile);
      }
      if (gridLayer) {
        gridLayer.off();
        map.removeLayer(gridLayer);
      }
    };
  }, [trafficOpen, trafficRetrySeed]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const layer = L.layerGroup().addTo(map);

    if (directions && directions.coordinates.length >= 2) {
      const latLngs = directions.coordinates.map(([lat, lng]) => [lat, lng] as [number, number]);
      const color = ROUTE_COLORS[directions.congestionLevel] ?? '#2563eb';
      L.polyline(latLngs, {
        color: '#ffffff',
        weight: 8,
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(layer);
      L.polyline(latLngs, {
        color,
        weight: 5,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
        className: `responder-route-line congestion-${directions.congestionLevel.toLowerCase()}`,
      }).addTo(layer);
    }

    if (originLat !== null && originLng !== null) {
      const originMarker = L.marker([originLat, originLng], {
        icon: createScenePinIcon('#2563eb', 'S'),
        title: originLabel,
      }).addTo(layer);
      const tip = document.createElement('span');
      tip.textContent = originLabel;
      originMarker.bindTooltip(tip, { direction: 'top' });
    }

    const destMarker = L.marker([destLat, destLng], {
      icon: createScenePinIcon('#dc2626', '!'),
      title: destLabel,
      zIndexOffset: 500,
    }).addTo(layer);
    const destTip = document.createElement('span');
    destTip.textContent = destLabel;
    destMarker.bindTooltip(destTip, { direction: 'top' });

    let bounds: L.LatLngBounds | null = null;
    if (directions && directions.coordinates.length >= 2) {
      bounds = L.latLngBounds(
        directions.coordinates.map(([lat, lng]) => [lat, lng] as [number, number]),
      );
      bounds.extend([destLat, destLng]);
      if (originLat !== null && originLng !== null) {
        bounds.extend([originLat, originLng]);
      }
    } else if (originLat !== null && originLng !== null) {
      bounds = L.latLngBounds([
        [originLat, originLng],
        [destLat, destLng],
      ]);
    }

    latestViewRef.current = { bounds, destLat, destLng };
    applyMapViewport(map, latestViewRef.current, Boolean(bounds));

    return () => {
      map.removeLayer(layer);
    };
  }, [destLabel, destLat, destLng, directions, originLabel, originLat, originLng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.invalidateSize({ pan: false });
    const timer = window.setTimeout(() => {
      if (!mapRef.current) return;
      mapRef.current.invalidateSize({ pan: false });
      applyMapViewport(mapRef.current, latestViewRef.current, true);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [expanded]);

  function chooseBasemap(next: 'streets' | 'satellite') {
    setTileFailed(false);
    if (next === 'streets') {
      setStreetSource('osm');
    }
    setBasemap(next);
  }

  return (
    <div
      className={
        expanded
          ? 'relative isolate overflow-hidden rounded-xl border border-primary/40 bg-muted shadow-md ring-2 ring-primary/15 transition-shadow duration-300'
          : 'relative isolate overflow-hidden rounded-lg border border-border bg-muted transition-shadow duration-300'
      }
      data-testid="responder-route-map"
      data-basemap={basemap}
      data-expanded={expanded ? 'true' : 'false'}
      data-street-source={basemap === 'streets' ? streetSource : undefined}
    >
      <div
        ref={containerRef}
        className="w-full transition-[height] duration-500 ease-out motion-reduce:transition-none"
        style={{ height: expanded ? 420 : 260 }}
        role="region"
        aria-label="Bản đồ dẫn đường hiện trường"
      />

      <div className="pointer-events-none absolute right-2 top-2 z-[400] flex max-w-[calc(100%-3rem)] flex-col items-end gap-1.5">
        {basemap === 'streets' && !tileFailed && (
          <div
            role="status"
            data-source={streetSource === 'osm' ? 'primary' : 'fallback'}
            className={
              streetSource === 'osm'
                ? 'pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-2.5 py-0.5 text-[10px] font-semibold text-foreground shadow-sm'
                : 'pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50/95 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 shadow-sm dark:border-amber-700 dark:bg-card/95 dark:text-amber-300'
            }
          >
            <span
              aria-hidden="true"
              className={
                streetSource === 'osm'
                  ? 'size-1.5 shrink-0 rounded-full bg-emerald-600'
                  : 'size-1.5 shrink-0 rounded-full bg-amber-600'
              }
            />
            <span>
              {streetSource === 'osm' ? 'Map chính · OpenStreetMap' : 'Map dự phòng · Esri'}
            </span>
            {streetSource === 'esri' && (
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setTileFailed(false);
                  setStreetSource('osm');
                }}
              >
                Thử map chính
              </button>
            )}
          </div>
        )}

        <div
          className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-sm"
          aria-label="Nền bản đồ hiện trường"
        >
          <Button
            type="button"
            size="sm"
            variant={basemap === 'streets' ? 'default' : 'ghost'}
            className="h-6 px-2 text-[10px]"
            aria-pressed={basemap === 'streets'}
            onClick={() => chooseBasemap('streets')}
          >
            Đường phố
          </Button>
          <Button
            type="button"
            size="sm"
            variant={basemap === 'satellite' ? 'default' : 'ghost'}
            className="h-6 px-2 text-[10px]"
            aria-pressed={basemap === 'satellite'}
            onClick={() => chooseBasemap('satellite')}
          >
            Vệ tinh
          </Button>
          <Button
            type="button"
            size="sm"
            variant={trafficOpen ? 'default' : 'ghost'}
            className="h-6 px-2 text-[10px]"
            aria-pressed={trafficOpen}
            onClick={() => {
              setTrafficError(null);
              setTrafficOpen((prev) => !prev);
            }}
          >
            <Activity size={11} aria-hidden="true" />
            Giao thông
          </Button>
          {onToggleExpanded && (
            <Button
              type="button"
              size="sm"
              variant={expanded ? 'default' : 'ghost'}
              className="h-6 w-6 p-0"
              aria-label={expanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'}
              title={expanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'}
              aria-pressed={expanded}
              onClick={onToggleExpanded}
            >
              {expanded ? (
                <Minimize2 size={11} aria-hidden="true" />
              ) : (
                <Maximize2 size={11} aria-hidden="true" />
              )}
            </Button>
          )}
        </div>
      </div>

      {tileFailed && (
        <div
          role="status"
          className="absolute inset-x-2 bottom-2 z-[400] flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50/95 px-2.5 py-1.5 text-xs text-amber-900 shadow-sm dark:border-amber-700 dark:bg-card/95 dark:text-amber-200"
        >
          <span>Chưa tải được nền {basemap === 'streets' ? 'đường phố' : 'vệ tinh'}.</span>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => chooseBasemap(basemap === 'streets' ? 'satellite' : 'streets')}
          >
            {basemap === 'streets' ? 'Chuyển sang vệ tinh' : 'Chuyển sang đường phố'}
          </button>
        </div>
      )}

      {trafficOpen && trafficError && (
        <div
          role="alert"
          className="absolute inset-x-2 bottom-2 z-[400] grid gap-1.5 rounded-md border border-destructive/40 bg-card/95 px-2.5 py-2 text-xs text-destructive shadow-sm"
        >
          <span>{trafficError}</span>
          <div className="flex gap-3 font-semibold">
            <button
              type="button"
              className="underline"
              onClick={() => {
                setTrafficError(null);
                setTrafficRetrySeed((seed) => seed + 1);
              }}
            >
              Thử lại
            </button>
            <button
              type="button"
              className="underline"
              onClick={() => {
                setTrafficOpen(false);
                setTrafficError(null);
              }}
            >
              Tắt lớp
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
