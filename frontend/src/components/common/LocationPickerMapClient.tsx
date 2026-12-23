'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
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
      zoomControl: true,
    });

    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    });
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    tiles.addTo(map);
    tileLayerRef.current = tiles;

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
      tiles.off();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      tileLayerRef.current = null;
    };
    // Khởi tạo bản đồ một lần duy nhất; cập nhật vị trí qua effect bên dưới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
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
    map.panTo(latLng, { animate: true });
  }, [latitude, longitude, readOnly, zoom]);

  return (
    <div
      style={{ position: 'relative', isolation: 'isolate', zIndex: 0 }}
      className={className ?? 'w-full overflow-hidden rounded-lg border border-border bg-secondary'}
    >
      <div
        ref={containerRef}
        style={{ height }}
        aria-label={readOnly ? 'Bản đồ vị trí sự cố' : 'Bản đồ chọn vị trí'}
      />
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
        </div>
      )}
    </div>
  );
}
