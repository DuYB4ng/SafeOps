'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowUpRight, Layers, MapPin, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { OpEmpty, OpHeading, OpSelect } from '../../components/OperatorControls';
import { previewHref } from '../../components/OperatorWorkspace';
import { OperatorDispatch } from './IncidentScreens';
import { previewIncidents, previewUnits } from '../fixtures';

const Canvas = dynamic(() => import('../OperatorMapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="op-map-loading" role="status">
      Đang tải bản đồ…
    </div>
  ),
});
export function OperatorMap() {
  const [priority, setPriority] = useState('ALL');
  const [type, setType] = useState('ALL');
  const [status, setStatus] = useState('OPEN');
  const [showUnits, setShowUnits] = useState(true);
  const [selected, setSelected] = useState(previewIncidents[0].id);
  const [dispatch, setDispatch] = useState(false);
  const incidents = previewIncidents.filter(
    (item) =>
      !['CLOSED', 'CANCELLED', 'RESOLVED'].includes(item.status) &&
      (priority === 'ALL' || item.priority === priority) &&
      (type === 'ALL' || item.type === type) &&
      (status === 'OPEN' || item.status === status),
  );
  const incident = incidents.find((item) => item.id === selected) ?? incidents[0];
  const units = showUnits ? previewUnits.filter((unit) => unit.status === 'AVAILABLE') : [];
  return (
    <>
      <OpHeading
        title="Bản đồ trực chiến"
        description="Theo dõi sự cố đang mở và vị trí lực lượng trong cùng một không gian."
      />
      <div className="op-filter-bar">
        <OpSelect
          label="Loại sự cố bản đồ"
          value={type}
          onChange={setType}
          options={[
            { value: 'ALL', label: 'Tất cả loại sự cố' },
            ...new Set(previewIncidents.map((item) => item.type)),
          ]}
        />
        <OpSelect
          label="Ưu tiên bản đồ"
          value={priority}
          onChange={setPriority}
          options={[{ value: 'ALL', label: 'Tất cả ưu tiên' }, 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW']}
        />
        <OpSelect
          label="Trạng thái bản đồ"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'OPEN', label: 'Sự cố đang mở' },
            'CONFIRMED',
            'DISPATCHED',
            'IN_PROGRESS',
          ]}
        />
        <Button variant="outline" aria-pressed={showUnits} onClick={() => setShowUnits(!showUnits)}>
          <Layers size={16} />
          Lực lượng sẵn sàng
        </Button>
      </div>
      <div className="op-split op-map-split">
        <section className="op-card op-map-main">
          <Canvas
            incidents={incidents}
            units={units}
            selectedId={incident?.id ?? null}
            onSelect={setSelected}
          />
        </section>
        <aside className="op-stack">
          {incident ? (
            <section className="op-card">
              <div className="op-card-body op-stack">
                <div className="op-row-between">
                  <span className="op-code">{incident.code}</span>
                  {incident.overdue && <span className="op-pill danger">Quá SLA</span>}
                </div>
                <div className="op-actions">
                  <SeverityBadge priority={incident.priority} />
                  <IncidentStatusBadge status={incident.status} />
                </div>
                <h2>{incident.title}</h2>
                <p className="op-location">
                  <MapPin size={15} />
                  {incident.location}
                </p>
                <div className="op-map-suggestion">
                  <strong>Đơn vị sẵn sàng</strong>
                  <p>Đội Kỹ thuật Điện 01</p>
                  <small>Khoảng cách minh họa: 280 m</small>
                </div>
                {incident.allowedActions.includes('DISPATCH') && (
                  <Button onClick={() => setDispatch(true)}>
                    <Send size={16} />
                    Điều phối
                  </Button>
                )}
                <Button variant="outline" asChild>
                  <Link href={previewHref(`/incidents/${incident.id}`)}>
                    Xem hồ sơ đầy đủ
                    <ArrowUpRight size={15} />
                  </Link>
                </Button>
              </div>
            </section>
          ) : (
            <OpEmpty message="Không có sự cố phù hợp trên bản đồ." />
          )}
          <section className="op-card">
            <div className="op-card-heading">
              <h2>Sự cố trên bản đồ ({incidents.length})</h2>
            </div>
            <div className="op-map-list">
              {incidents.map((item) => (
                <button
                  key={item.id}
                  aria-pressed={incident?.id === item.id}
                  onClick={() => setSelected(item.id)}
                >
                  <div className="op-row-between">
                    <span className="op-code">{item.code}</span>
                    <SeverityBadge priority={item.priority} />
                  </div>
                  <p>{item.title}</p>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
      {incident && (
        <OperatorDispatch incident={incident} open={dispatch} onOpenChange={setDispatch} />
      )}
    </>
  );
}
