'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { GeoPoint } from '@/types/geo';
import { UTH_MAIN_CAMPUS } from '@/lib/locations';
import type { AreaMapExample } from '../area-map-fixtures';

type Props = {
  center: GeoPoint;
  radius: number;
  examples: readonly AreaMapExample[];
  selectedId: string | null;
  onCenterChange: (point: GeoPoint) => void;
  onSelect: (id: string) => void;
};

export default function ReporterAreaMapCanvas({
  center,
  radius,
  examples,
  selectedId,
  onCenterChange,
  onSelect,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tilesRef = useRef<L.TileLayer | null>(null);
  const callbacks = useRef({ onCenterChange, onSelect });
  const [tileError, setTileError] = useState(false);
  const { latitude, longitude } = center;

  useEffect(() => {
    callbacks.current = { onCenterChange, onSelect };
  }, [onCenterChange, onSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, {
      center: [UTH_MAIN_CAMPUS.latitude, UTH_MAIN_CAMPUS.longitude],
      zoom: 15,
      zoomControl: true,
      scrollWheelZoom: false,
    });
    mapRef.current = map;
    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    });
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    tiles.addTo(map);
    tilesRef.current = tiles;
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
    map.on('click', (event: L.LeafletMouseEvent) =>
      callbacks.current.onCenterChange({
        latitude: Number(event.latlng.lat.toFixed(6)),
        longitude: Number(event.latlng.lng.toFixed(6)),
      }),
    );
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(container);
    return () => {
      observer.disconnect();
      tiles.off();
      map.remove();
      mapRef.current = null;
      tilesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const circle = L.circle([latitude, longitude], {
      radius,
      color: '#2563eb',
      weight: 1.5,
      fillOpacity: 0.06,
    }).addTo(map);
    const marker = L.circleMarker([latitude, longitude], {
      radius: 7,
      color: '#ffffff',
      weight: 3,
      fillColor: '#2563eb',
      fillOpacity: 1,
    }).addTo(map);
    const text = document.createElement('span');
    text.textContent = 'Tâm khu vực đang xem';
    marker.bindTooltip(text);
    map.fitBounds(circle.getBounds(), { padding: [24, 24], maxZoom: 17, animate: false });
    return () => {
      map.removeLayer(circle);
      map.removeLayer(marker);
    };
  }, [latitude, longitude, radius]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    examples.forEach((item) => {
      const marker = L.marker([item.latitude, item.longitude], {
        title: item.title,
        keyboard: true,
        bubblingMouseEvents: false,
        icon: L.divIcon({
          className: `area-incident-marker${selectedId === item.id ? ' is-selected' : ''}`,
          html: `<span class="area-incident-dot" data-priority="${item.priority}">!</span>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        }),
      });
      const label = document.createElement('span');
      label.textContent = item.title;
      marker.bindTooltip(label);
      marker.on('click', () => callbacks.current.onSelect(item.id));
      marker.addTo(layer);
      if (selectedId === item.id) marker.openTooltip();
    });
    return () => {
      layer.clearLayers();
      map.removeLayer(layer);
    };
  }, [examples, selectedId]);

  useEffect(() => {
    const selected = examples.find((item) => item.id === selectedId);
    if (selected)
      mapRef.current?.panTo([selected.latitude, selected.longitude], { animate: false });
  }, [examples, selectedId]);

  return (
    <div className="area-map-canvas">
      <div ref={containerRef} className="area-map-leaflet" aria-label="Bản đồ khu vực xung quanh" />
      {tileError && (
        <div className="area-map-tile-error" role="status">
          Không tải được nền bản đồ. Hãy kiểm tra kết nối mạng.
          <button type="button" onClick={() => tilesRef.current?.redraw()}>
            Thử tải lại
          </button>
        </div>
      )}
    </div>
  );
}
