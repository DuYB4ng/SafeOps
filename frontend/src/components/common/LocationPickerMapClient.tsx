'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from '@/components/ui/button';
import type { GeoPoint } from '@/types/geo';
import { DEFAULT_MAP_CENTER } from '@/lib/locations';

// Tâm bản đồ mặc định khu vực TP.HCM theo Quy tắc 20 mục 5.
export const DEFAULT_HCM_CENTER = DEFAULT_MAP_CENTER;

export type LocationPickerMapProps = {
  value: GeoPoint | null;
  onChange?: (point: GeoPoint) => void;
  readOnly?: boolean;
  height?: number;
  zoom?: number;
  className?: string;
};

type StreetSource = 'osm' | 'esri';

function createPinIcon() {
  return L.divIcon({
    className: 'safeops-picker-pin',
    html: '<div style="width:18px;height:18px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.35);"></div>',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

export default function LocationPickerMapClient({
  value,
  onChange,
  readOnly = false,
  height = 280,
  zoom = 15,
  className,
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const [basemap, setBasemap] = useState<'streets' | 'satellite'>('streets');
  const [streetSource, setStreetSource] = useState<StreetSource>('osm');
  const [tileError, setTileError] = useState(false);
  const latitude = value?.latitude;
  const longitude = value?.longitude;

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const initial = value ?? DEFAULT_HCM_CENTER;
    const map = L.map(container, {
      center: [initial.latitude, initial.longitude],
      zoom,
      maxZoom: 19,
      zoomControl: true,
    });

    if (value) {
      const marker = L.marker([value.latitude, value.longitude], {
        draggable: !readOnly,
        icon: createPinIcon(),
      }).addTo(map);

      if (!readOnly) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onChangeRef.current?.({
            latitude: Number(pos.lat.toFixed(6)),
            longitude: Number(pos.lng.toFixed(6)),
          });
        });
      }
      markerRef.current = marker;
    }

    if (!readOnly) {
      map.on('click', (event: L.LeafletMouseEvent) => {
        const next: GeoPoint = {
          latitude: Number(event.latlng.lat.toFixed(6)),
          longitude: Number(event.latlng.lng.toFixed(6)),
        };
        if (markerRef.current) {
          markerRef.current.setLatLng([next.latitude, next.longitude]);
        } else {
          const marker = L.marker([next.latitude, next.longitude], {
            draggable: true,
            icon: createPinIcon(),
          }).addTo(map);
          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            onChangeRef.current?.({
              latitude: Number(pos.lat.toFixed(6)),
              longitude: Number(pos.lng.toFixed(6)),
            });
          });
          markerRef.current = marker;
        }
        onChangeRef.current?.(next);
      });
    }

    mapRef.current = map;
    const resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resizeObserver.observe(container);
    const frame = requestAnimationFrame(() => map.invalidateSize({ pan: false }));

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      map.stop();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      tileLayerRef.current = null;
    };
    // Khởi tạo bản đồ một lần duy nhất; cập nhật vị trí, mức thu phóng và nền bản đồ qua các effect bên dưới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const tiles =
      basemap === 'streets'
        ? streetSource === 'osm'
          ? L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
              attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
              maxZoom: 19,
            })
          : L.tileLayer(
              'https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
              {
                attribution:
                  'Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Source: Esri, TomTom, Garmin, OpenStreetMap contributors',
                maxZoom: 19,
              },
            )
        : L.tileLayer(
            'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            {
              attribution:
                'Tiles &copy; <a href="https://doc.arcgis.com/en/data-appliance/2025/maps/world-imagery.htm">Esri</a>',
              maxZoom: 19,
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
      setTileError(true);
    };
    const onTileLoad = () => setTileError(false);

    tiles.on('tileerror', onTileError);
    tiles.on('tileload', onTileLoad);
    tiles.addTo(map);
    tileLayerRef.current = tiles;

    return () => {
      tiles.off('tileerror', onTileError);
      tiles.off('tileload', onTileLoad);
      map.removeLayer(tiles);
      if (tileLayerRef.current === tiles) {
        tileLayerRef.current = null;
      }
    };
  }, [basemap, streetSource]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.stop();
    if (latitude === undefined || longitude === undefined) {
      markerRef.current?.remove();
      markerRef.current = null;
      map.setView([DEFAULT_MAP_CENTER.latitude, DEFAULT_MAP_CENTER.longitude], zoom, {
        animate: false,
      });
      return;
    }

    const latLng: [number, number] = [latitude, longitude];
    if (markerRef.current) {
      markerRef.current.setLatLng(latLng);
    } else {
      const marker = L.marker(latLng, {
        draggable: !readOnly,
        icon: createPinIcon(),
      }).addTo(map);
      if (!readOnly) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onChangeRef.current?.({
            latitude: Number(pos.lat.toFixed(6)),
            longitude: Number(pos.lng.toFixed(6)),
          });
        });
      }
      markerRef.current = marker;
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const targetZoom = Math.max(map.getZoom(), zoom);
    map.setView(latLng, targetZoom, { animate: !prefersReducedMotion });
  }, [latitude, longitude, readOnly, zoom]);

  function chooseBasemap(next: 'streets' | 'satellite') {
    setTileError(false);
    if (next === 'streets') {
      setStreetSource('osm');
    }
    setBasemap(next);
  }

  return (
    <div
      style={{ position: 'relative', isolation: 'isolate', zIndex: 0 }}
      className={className ?? 'w-full overflow-hidden rounded-lg border border-border bg-secondary'}
      data-basemap={basemap}
      data-street-source={basemap === 'streets' ? streetSource : undefined}
    >
      <div
        ref={containerRef}
        style={{ height }}
        aria-label={readOnly ? 'Bản đồ vị trí sự cố' : 'Bản đồ chọn vị trí'}
      />
      <div className="pointer-events-none absolute right-2 top-2 z-[400] flex max-w-[calc(100%-3rem)] flex-col items-end gap-1">
        {basemap === 'streets' && !tileError && (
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
                  setTileError(false);
                  setStreetSource('osm');
                }}
              >
                Thử map chính
              </button>
            )}
          </div>
        )}
        <div
          className="pointer-events-auto flex items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-sm"
          aria-label="Nền bản đồ vị trí"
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
        </div>
      </div>
      {tileError && (
        <div
          role="status"
          className="absolute inset-x-2 bottom-7 z-[1000] rounded-md border bg-card p-2 text-xs text-card-foreground shadow-sm"
        >
          Không tải được nền bản đồ. Tọa độ và ghim vẫn được giữ.
          <button
            type="button"
            className="ml-2 font-semibold text-primary underline"
            onClick={() => tileLayerRef.current?.redraw()}
          >
            Thử tải lại bản đồ
          </button>
          <button
            type="button"
            className="ml-2 font-semibold text-primary underline"
            onClick={() => chooseBasemap(basemap === 'streets' ? 'satellite' : 'streets')}
          >
            {basemap === 'streets' ? 'Chuyển sang vệ tinh' : 'Chuyển sang đường phố'}
          </button>
        </div>
      )}
    </div>
  );
}
