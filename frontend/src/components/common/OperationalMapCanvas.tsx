'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Activity, Crosshair, Expand, Layers3, LocateFixed, Minus, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { clusterMapIncidents } from '@/lib/map/geometry';
import { OPERATOR_MAP_CENTER as mapCenter } from '@/lib/map/config';
import { routingApi } from '@/services/routing.service';
import type { MapIncident, MapUnit } from '@/types/map';
import type { CongestionLevel, MapActiveRoute } from '@/types/routing';
import './OperationalMapCanvas.css';

type LeafletCanvasProps = {
  incidents: readonly MapIncident[];
  units: readonly MapUnit[];
  showUnits: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUnitSelect: (id: string) => void;
  fitOnLoad?: boolean;
  enableTraffic?: boolean;
  activeRoute?: MapActiveRoute | null;
};

type StreetSource = 'osm' | 'esri';

type TrafficTileElement = HTMLImageElement & {
  __abort?: AbortController;
  __objectUrl?: string;
};

const ROUTE_COLORS: Record<CongestionLevel, string> = {
  CLEAR: '#16a34a',
  MODERATE: '#d97706',
  HEAVY: '#dc2626',
};

function markerContent(className: string, symbol: string, label?: string) {
  const root = document.createElement('div');
  root.className = className;
  const core = document.createElement('span');
  core.className = 'operator-map-pin-core';
  core.textContent = symbol;
  root.appendChild(core);
  if (label) {
    const caption = document.createElement('span');
    caption.className = 'operator-map-pin-label';
    caption.textContent = label;
    root.appendChild(caption);
  }
  return root;
}

export default function LeafletCanvas({
  incidents,
  units,
  showUnits,
  selectedId,
  onSelect,
  onUnitSelect,
  fitOnLoad = false,
  enableTraffic = false,
  activeRoute = null,
}: LeafletCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [basemap, setBasemap] = useState<'streets' | 'satellite'>('streets');
  const [streetSource, setStreetSource] = useState<StreetSource>('osm');
  const [grouped, setGrouped] = useState(true);
  const [zoom, setZoom] = useState(16);
  const [tileFailed, setTileFailed] = useState(false);
  const [trafficOpen, setTrafficOpen] = useState(false);
  const [trafficError, setTrafficError] = useState<string | null>(null);
  const [trafficRetrySeed, setTrafficRetrySeed] = useState(0);
  const fitted = useRef(false);
  const fittedRouteKey = useRef<string | null>(null);
  const [clusterIds, setClusterIds] = useState<string[]>([]);
  const clusterIncidents = incidents.filter((item) => clusterIds.includes(item.id));

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, {
      center: [mapCenter.latitude, mapCenter.longitude],
      zoom: 16,
      minZoom: 13,
      maxZoom: 19,
      zoomControl: false,
      scrollWheelZoom: true,
    });
    mapRef.current = map;
    const onZoom = () => setZoom(map.getZoom());
    map.on('zoomend', onZoom);
    L.control.scale({ position: 'bottomleft', imperial: false, maxWidth: 100 }).addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      map.off('zoomend', onZoom);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!fitOnLoad || fitted.current || !map || !incidents.length) return;
    map.fitBounds(
      L.latLngBounds(incidents.map((item) => [item.latitude, item.longitude] as [number, number])),
      { padding: [50, 60], maxZoom: 16, animate: false },
    );
    fitted.current = true;
  }, [fitOnLoad, incidents]);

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
                'Tiles &copy; <a href="https://doc.arcgis.com/en/data-appliance/2025/maps/world-imagery.htm">Esri</a> &mdash; Esri, Maxar, Earthstar Geographics, and the GIS User Community',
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
    if (!map || !enableTraffic || !trafficOpen) return;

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
            tile.className = 'leaflet-tile operator-map-traffic-tile';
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
          className: 'operator-map-traffic-layer',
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
  }, [enableTraffic, trafficOpen, trafficRetrySeed]);

  const routeDirections = activeRoute?.directions ?? null;
  const routeOriginUnitId = activeRoute?.unitId ?? null;
  const routeTargetIncidentId = activeRoute?.incidentId ?? null;

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (
      !routeDirections ||
      !routeOriginUnitId ||
      !routeTargetIncidentId ||
      routeDirections.coordinates.length < 2
    ) {
      fittedRouteKey.current = null;
      return;
    }

    const layer = L.layerGroup().addTo(map);
    const latLngs = routeDirections.coordinates.map(([lat, lng]) => [lat, lng] as [number, number]);
    const color = ROUTE_COLORS[routeDirections.congestionLevel] ?? '#2563eb';

    L.polyline(latLngs, {
      color: '#ffffff',
      weight: 9,
      opacity: 0.92,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
      className: 'operator-map-route-casing',
    }).addTo(layer);

    L.polyline(latLngs, {
      color,
      weight: 5,
      opacity: 0.96,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
      className: `operator-map-route-line congestion-${routeDirections.congestionLevel.toLowerCase()}`,
    }).addTo(layer);

    L.circleMarker(latLngs[0], {
      radius: 7,
      color: '#ffffff',
      weight: 2.5,
      fillColor: color,
      fillOpacity: 1,
      interactive: false,
    }).addTo(layer);

    const routeKey = `${routeOriginUnitId}:${routeTargetIncidentId}`;
    if (fittedRouteKey.current !== routeKey) {
      fittedRouteKey.current = routeKey;
      const container = map.getContainer();
      const bounds = container.getBoundingClientRect();
      const summary = container
        .closest('.operator-map-stage')
        ?.querySelector('.operator-map-summary');
      const summaryBounds = summary?.getBoundingClientRect();
      const mobile = window.matchMedia('(max-width: 767px)').matches;
      const paddingRight = !mobile && summaryBounds ? bounds.right - summaryBounds.left + 40 : 40;
      const paddingBottom = mobile && summaryBounds ? bounds.bottom - summaryBounds.top + 40 : 100;
      map.fitBounds(L.latLngBounds(latLngs), {
        paddingTopLeft: [40, 120],
        paddingBottomRight: [paddingRight, paddingBottom],
        maxZoom: 17,
        animate: false,
      });
    }

    return () => {
      map.removeLayer(layer);
    };
  }, [routeDirections, routeOriginUnitId, routeTargetIncidentId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    function drawMarkers() {
      if (!map) return;
      layer.clearLayers();
      const clusters = clusterMapIncidents(
        incidents,
        (item) => map.latLngToLayerPoint([item.latitude, item.longitude]),
        selectedId,
        grouped && map.getZoom() < 19,
      );
      for (const cluster of clusters) {
        if (cluster.incidents.length > 1) {
          const danger = cluster.incidents.some((item) => item.priority === 'CRITICAL');
          const content = document.createElement('span');
          content.className = danger
            ? 'operator-map-cluster cluster-critical'
            : 'operator-map-cluster';
          content.textContent = String(cluster.incidents.length);
          const center = map.layerPointToLatLng(L.point(cluster.x, cluster.y));
          const marker = L.marker(center, {
            icon: L.divIcon({
              html: content,
              className: 'operator-map-cluster-wrapper',
              iconSize: [44, 44],
              iconAnchor: [22, 22],
            }),
            keyboard: true,
            title: `Mở cụm ${cluster.incidents.length} sự cố`,
          }).addTo(layer);
          marker
            .getElement()
            ?.setAttribute('aria-label', `Mở cụm ${cluster.incidents.length} sự cố`);
          marker.on('click', () => {
            setClusterIds(cluster.incidents.map((item) => item.id));
          });
        } else {
          const incident = cluster.incidents[0];
          const active = incident.id === selectedId;
          const icon = L.divIcon({
            html: markerContent(
              `operator-map-incident-pin priority-${incident.priority.toLowerCase()}${active ? ' is-selected' : ''}`,
              incident.priority === 'CRITICAL' ? '!' : '•',
              active || !incident.clusterable ? `#${incident.code}` : undefined,
            ),
            className: 'operator-map-icon',
            iconSize: [34, 34],
            iconAnchor: [17, 17],
          });
          const marker = L.marker([incident.latitude, incident.longitude], {
            icon,
            keyboard: true,
            title: `Sự cố ${incident.code}`,
            zIndexOffset: active ? 1000 : 0,
            riseOnHover: true,
          }).addTo(layer);
          marker.getElement()?.setAttribute('aria-label', `Sự cố ${incident.code}`);
          marker.on('click', () => onSelect(incident.id));
        }
      }
      if (showUnits)
        for (const unit of units) {
          const isRouteOrigin = activeRoute?.unitId === unit.id;
          const icon = L.divIcon({
            html: markerContent(
              `operator-map-unit-pin status-${unit.status.toLowerCase()}${isRouteOrigin ? ' is-routing' : ''}`,
              'S',
              unit.name,
            ),
            className: 'operator-map-icon',
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          });
          const marker = L.marker([unit.latitude, unit.longitude], {
            icon,
            keyboard: true,
            title: `Lực lượng ${unit.name}`,
            zIndexOffset: isRouteOrigin ? 900 : 0,
          }).addTo(layer);
          marker.getElement()?.setAttribute('aria-label', `Lực lượng ${unit.name}`);
          marker.on('click', () => onUnitSelect(unit.id));
        }
    }
    drawMarkers();
    map.on('zoomend moveend', drawMarkers);
    return () => {
      map.off('zoomend moveend', drawMarkers);
      map.removeLayer(layer);
    };
  }, [
    incidents,
    units,
    showUnits,
    selectedId,
    grouped,
    onSelect,
    onUnitSelect,
    activeRoute?.unitId,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    const summary = map
      .getContainer()
      .closest('.operator-map-stage')
      ?.querySelector('.operator-map-summary');
    function drawEdgeIndicators() {
      if (!map) return;
      layer.clearLayers();
      const size = map.getSize();
      if (size.x < 100 || size.y < 180) return;
      const bounds = map.getContainer().getBoundingClientRect();
      const summaryBounds = summary?.getBoundingClientRect();
      const mobile = window.matchMedia('(max-width: 767px)').matches;
      const left = 28;
      let right = size.x - 60;
      const top = 90;
      let bottom = size.y - 120;
      if (summaryBounds) {
        if (mobile) bottom = Math.min(bottom, summaryBounds.top - bounds.top - 28);
        else if (summaryBounds.left - bounds.left > 110)
          right = Math.min(right, summaryBounds.left - bounds.left - 28);
        else bottom = Math.min(bottom, summaryBounds.top - bounds.top - 24);
      }
      bottom = Math.max(top, bottom);
      right = Math.max(left + 44, right);
      const center = L.point((left + right) / 2, (top + bottom) / 2);
      const groups: { x: number; y: number; angle: number; incidents: MapIncident[] }[] = [];
      for (const incident of incidents) {
        const point = map.latLngToContainerPoint([incident.latitude, incident.longitude]);
        if (point.x >= 0 && point.x <= size.x && point.y >= 0 && point.y <= size.y) continue;
        const dx = point.x - center.x;
        const dy = point.y - center.y;
        const scale = Math.min(
          dx === 0 ? Infinity : (right - left) / 2 / Math.abs(dx),
          dy === 0 ? Infinity : (bottom - top) / 2 / Math.abs(dy),
        );
        const x = center.x + dx * scale;
        const y = center.y + dy * scale;
        const existing = groups.find((group) => Math.hypot(group.x - x, group.y - y) < 48);
        if (existing) existing.incidents.push(incident);
        else groups.push({ x, y, angle: Math.atan2(dy, dx), incidents: [incident] });
      }
      for (const group of groups) {
        const incident =
          group.incidents.find((item) => item.priority === 'CRITICAL') ??
          group.incidents.find((item) => item.priority === 'HIGH') ??
          group.incidents[0];
        const content = markerContent(
          `operator-map-edge-dot priority-${incident.priority.toLowerCase()}`,
          group.incidents.length > 1 ? String(group.incidents.length) : '•',
        );
        const arrow = document.createElement('span');
        arrow.className = 'operator-map-edge-arrow';
        arrow.textContent = '➜';
        arrow.style.transform = `rotate(${group.angle}rad)`;
        content.appendChild(arrow);
        const label =
          group.incidents.length > 1
            ? `Đến ${group.incidents.length} sự cố ngoài khung hình`
            : `Đến sự cố ${incident.code} ngoài khung hình`;
        const marker = L.marker(map.containerPointToLatLng([group.x, group.y]), {
          icon: L.divIcon({
            html: content,
            className: 'operator-map-icon',
            iconSize: [40, 40],
            iconAnchor: [20, 20],
          }),
          keyboard: true,
          title: label,
          zIndexOffset: 2000,
        }).addTo(layer);
        marker.getElement()?.setAttribute('aria-label', label);
        marker.bindTooltip(`${group.incidents.length} sự cố ngoài khung hình · Bấm để định vị`, {
          direction: 'auto',
        });
        marker.on('click', () => {
          if (group.incidents.length === 1) {
            map.setView([incident.latitude, incident.longitude], Math.max(16, map.getZoom()), {
              animate: false,
            });
            onSelect(incident.id);
          } else {
            map.fitBounds(
              L.latLngBounds(
                group.incidents.map((item) => [item.latitude, item.longitude] as [number, number]),
              ),
              { padding: [70, 130], maxZoom: 17, animate: false },
            );
            setClusterIds(group.incidents.map((item) => item.id));
          }
        });
      }
    }
    drawEdgeIndicators();
    map.on('zoomend moveend resize', drawEdgeIndicators);
    const observer = new ResizeObserver(drawEdgeIndicators);
    if (summary) observer.observe(summary);
    return () => {
      observer.disconnect();
      map.off('zoomend moveend resize', drawEdgeIndicators);
      map.removeLayer(layer);
    };
  }, [incidents, selectedId, onSelect]);

  useEffect(() => {
    const map = mapRef.current;
    const incident = incidents.find((item) => item.id === selectedId);
    if (!map || !incident || activeRoute) return;
    const summaryEl = map
      .getContainer()
      .closest('.operator-map-stage')
      ?.querySelector('.operator-map-summary');
    function keepSelectedVisible() {
      if (!map || !incident) return;
      const size = map.getSize();
      if (!size.x || !size.y) return;
      const container = map.getContainer();
      const bounds = container.getBoundingClientRect();
      const summary = container
        .closest('.operator-map-stage')
        ?.querySelector('.operator-map-summary');
      const summaryBounds = summary?.getBoundingClientRect();
      const mobile = window.matchMedia('(max-width: 767px)').matches;
      const paddingRight = !mobile && summaryBounds ? bounds.right - summaryBounds.left + 36 : 36;
      const paddingBottom = mobile && summaryBounds ? bounds.bottom - summaryBounds.top + 36 : 100;
      const point: L.LatLngExpression = [incident.latitude, incident.longitude];
      if (!map.getBounds().contains(point))
        map.setView(point, Math.max(16, map.getZoom()), { animate: false });
      map.panInside(point, {
        paddingTopLeft: [36, 130],
        paddingBottomRight: [paddingRight, paddingBottom],
        animate: false,
      });
    }
    keepSelectedVisible();
    map.on('resize', keepSelectedVisible);
    const observer = new ResizeObserver(keepSelectedVisible);
    if (summaryEl) observer.observe(summaryEl);
    return () => {
      observer.disconnect();
      map.off('resize', keepSelectedVisible);
    };
  }, [selectedId, incidents, activeRoute]);

  function chooseBasemap(value: typeof basemap) {
    setTileFailed(false);
    if (value === 'streets') {
      setStreetSource('osm');
    }
    setBasemap(value);
  }
  function fitIncidents() {
    const map = mapRef.current;
    if (!map) return;
    if (!incidents.length) {
      map.setView([mapCenter.latitude, mapCenter.longitude], 16);
      return;
    }
    map.fitBounds(
      L.latLngBounds(incidents.map((item) => [item.latitude, item.longitude] as [number, number])),
      {
        paddingTopLeft: [30, 110],
        paddingBottomRight: [selectedId && map.getSize().x >= 600 ? 360 : 30, 100],
        maxZoom: 17,
        animate: false,
      },
    );
  }
  async function fullscreen() {
    try {
      const target = containerRef.current?.closest('.operator-map-stage');
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (target?.requestFullscreen) await target.requestFullscreen();
      else toast.info('Trình duyệt chưa hỗ trợ toàn màn hình.');
    } catch {
      toast.info('Chưa thể chuyển sang toàn màn hình.');
    }
  }

  return (
    <div
      className="operator-map-leaflet-wrapper"
      data-basemap={basemap}
      data-street-source={basemap === 'streets' ? streetSource : undefined}
    >
      <Dialog
        open={clusterIncidents.length > 0}
        onOpenChange={(open) => {
          if (!open) setClusterIds([]);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{clusterIncidents.length} sự cố tại khu vực này</DialogTitle>
            <DialogDescription>Chọn một sự cố để xem tóm tắt trên bản đồ.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            {clusterIncidents.map((incident) => (
              <button
                key={incident.id}
                type="button"
                className="grid min-w-0 gap-2 rounded-lg border bg-card p-4 text-left text-card-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                aria-label={`Xem sự cố ${incident.code}`}
                onClick={() => {
                  setClusterIds([]);
                  onSelect(incident.id);
                }}
              >
                <span className="break-words text-xs text-muted-foreground">#{incident.code}</span>
                <span className="break-words font-semibold">{incident.title}</span>
                <span className="flex flex-wrap gap-2">
                  <SeverityBadge priority={incident.priority} />
                  <IncidentStatusBadge status={incident.status} />
                </span>
                <span className="break-words text-sm text-muted-foreground">
                  {incident.location}
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <div
        ref={containerRef}
        className="operator-map-leaflet"
        role="region"
        aria-label="Bản đồ Leaflet điều hành"
        data-testid="operator-leaflet-map"
      />
      {tileFailed && (
        <p className="operator-map-tile-error" role="status">
          Chưa tải được nền {basemap === 'streets' ? 'đường phố' : 'vệ tinh'}.{' '}
          <button
            type="button"
            onClick={() => chooseBasemap(basemap === 'streets' ? 'satellite' : 'streets')}
          >
            {basemap === 'streets' ? 'Chuyển sang vệ tinh' : 'Chuyển sang đường phố'}
          </button>
        </p>
      )}
      {enableTraffic && trafficOpen && trafficError && (
        <div className="operator-map-traffic-notice" role="alert">
          <span>{trafficError}</span>
          <div>
            <button
              type="button"
              onClick={() => {
                setTrafficError(null);
                setTrafficRetrySeed((seed) => seed + 1);
              }}
            >
              Thử lại
            </button>
            <button
              type="button"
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
      <div className="operator-map-canvas-controls">
        {basemap === 'streets' && !tileFailed && (
          <div
            className="operator-map-source-badge"
            data-source={streetSource === 'osm' ? 'primary' : 'fallback'}
            role="status"
          >
            <span className="operator-map-source-dot" aria-hidden="true" />
            <span>
              {streetSource === 'osm' ? 'Map chính · OpenStreetMap' : 'Map dự phòng · Esri'}
            </span>
            {streetSource === 'esri' && (
              <button
                type="button"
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
        <div className="operator-map-basemaps" aria-label="Nền bản đồ">
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={basemap === 'streets'}
            onClick={() => chooseBasemap('streets')}
          >
            Đường phố
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={basemap === 'satellite'}
            onClick={() => chooseBasemap('satellite')}
          >
            Vệ tinh
          </Button>
          {enableTraffic && (
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={trafficOpen}
              onClick={() => {
                setTrafficError(null);
                setTrafficOpen((current) => !current);
              }}
            >
              <Activity size={11} aria-hidden="true" />
              Giao thông
            </Button>
          )}
        </div>
        <div className="operator-map-control-column">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Phóng to bản đồ"
            onClick={() => mapRef.current?.zoomIn()}
            disabled={zoom >= 19}
          >
            <Plus size={17} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Thu nhỏ bản đồ"
            onClick={() => mapRef.current?.zoomOut()}
            disabled={zoom <= 13}
          >
            <Minus size={17} />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Xem toàn bộ sự cố" onClick={fitIncidents}>
            <Crosshair size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Về tâm khu vực"
            onClick={() => mapRef.current?.setView([mapCenter.latitude, mapCenter.longitude], 16)}
          >
            <LocateFixed size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toàn màn hình bản đồ"
            onClick={fullscreen}
          >
            <Expand size={15} />
          </Button>
        </div>
      </div>
      <Button
        className="operator-map-cluster-toggle"
        size="sm"
        variant="outline"
        aria-pressed={grouped}
        onClick={() => setGrouped((current) => !current)}
      >
        <Layers3 size={12} />
        Gom cụm
      </Button>
      <span className="operator-map-zoom-readout" data-testid="map-zoom-level">
        Zoom {zoom}
      </span>
    </div>
  );
}
