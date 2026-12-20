'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { OperatorIncident, OperatorUnit } from '@/types/operator';
import 'leaflet/dist/leaflet.css';

export default function OperatorMapCanvas({
  incidents,
  units,
  selectedId,
  onSelect,
}: {
  incidents: readonly OperatorIncident[];
  units: readonly OperatorUnit[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, { center: [10.7782, 106.7024], zoom: 17 });
    map.current = instance;
    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    });
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    tiles.addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      tiles.off();
      instance.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const group = L.layerGroup().addTo(instance);
    for (const item of incidents) {
      const node = document.createElement('span');
      node.className = `op-map-marker op-map-${item.priority.toLowerCase()}${selectedId === item.id ? ' is-selected' : ''}`;
      node.textContent = '!';
      const icon = L.divIcon({
        className: 'op-map-icon',
        html: node,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      const marker = L.marker([item.latitude, item.longitude], {
        icon,
        title: `${item.code} · ${item.title}`,
        alt: item.title,
      }).addTo(group);
      const tooltip = document.createElement('span');
      tooltip.textContent = `${item.code} · ${item.priority}`;
      marker.bindTooltip(tooltip);
      marker.on('click', () => onSelect(item.id));
    }
    for (const unit of units) {
      const node = document.createElement('span');
      node.className = 'op-map-unit';
      node.textContent = 'U';
      const icon = L.divIcon({
        className: 'op-map-icon',
        html: node,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      const marker = L.marker([unit.latitude, unit.longitude], {
        icon,
        title: unit.name,
        alt: unit.name,
      }).addTo(group);
      const tooltip = document.createElement('span');
      tooltip.textContent = `${unit.name} · ${unit.status}`;
      marker.bindTooltip(tooltip);
    }
    const selected = incidents.find((item) => item.id === selectedId);
    if (selected) instance.panTo([selected.latitude, selected.longitude], { animate: false });
    return () => {
      group.clearLayers();
      group.remove();
    };
  }, [incidents, units, selectedId, onSelect]);
  return (
    <div className="op-leaflet-wrap">
      <div
        ref={container}
        className="op-leaflet"
        role="region"
        aria-label="Bản đồ sự cố và lực lượng minh họa"
      />
      {tileError && (
        <div className="op-map-warning" role="status">
          Chưa tải được nền bản đồ. Hãy kiểm tra kết nối mạng; các ghim vẫn là dữ liệu minh họa.
        </div>
      )}
      <div className="op-map-legend">
        <span>
          <i className="danger" />
          CRITICAL
        </span>
        <span>
          <i className="pending" />
          HIGH
        </span>
        <span>
          <i className="success" />
          Lực lượng
        </span>
      </div>
    </div>
  );
}
