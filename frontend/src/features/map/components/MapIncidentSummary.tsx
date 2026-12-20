'use client';

import { Clock3, MapPin, X } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import type { MapIncident } from '@/types/map';
import type { IncidentDetail } from '@/types/incidents';
import { DispatchStatusBadge } from '@/components/common/DispatchStatusBadge';

import { mapStatusLabels } from '../presentation';

export function MapIncidentSummary({
  incident,
  detail,
  loading,
  onClose,
  onSuggest,
  onDispatch,
}: {
  incident: MapIncident;
  detail?: IncidentDetail;
  loading?: boolean;
  onClose: () => void;
  onSuggest: (trigger: HTMLButtonElement) => void;
  onDispatch: (trigger: HTMLButtonElement) => void;
}) {
  const status = mapStatusLabels[incident.status];
  return (
    <section className="operator-map-summary" aria-label={`Tóm tắt ${incident.code}`}>
      <header>
        <div>
          <SeverityBadge priority={incident.priority} />
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
        <Button variant="ghost" size="icon" aria-label="Đóng tóm tắt sự cố" onClick={onClose}>
          <X size={15} />
        </Button>
      </header>
      <div className="operator-map-summary-body">
        <small>#{incident.code}</small>
        <h2>{incident.title}</h2>
        <p>
          <MapPin size={13} />
          {incident.location}
        </p>
        <p>
          <Clock3 size={13} />
          Tiếp nhận{' '}
          {new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          }).format(new Date(incident.receivedAt))}{' '}
          · Sự cố
        </p>
        {loading && <p role="status">Đang cập nhật chi tiết sự cố…</p>}
        <div className="operator-map-summary-description">
          <h3>Mô tả sự cố</h3>
          <p>{incident.description || (loading ? 'Đang tải mô tả…' : 'Chưa có mô tả.')}</p>
        </div>
        <dl className="operator-map-summary-metadata">
          <div>
            <dt>Loại sự cố</dt>
            <dd>{detail?.incidentType?.name ?? 'Chưa phân loại'}</dd>
          </div>
          <div>
            <dt>Tọa độ</dt>
            <dd>
              {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}
            </dd>
          </div>
          {detail?.reporter && (
            <div>
              <dt>Người báo cáo</dt>
              <dd>{detail.reporter.fullName}</dd>
            </div>
          )}
          {detail?.updatedAt && (
            <div>
              <dt>Cập nhật gần nhất</dt>
              <dd>
                {new Intl.DateTimeFormat('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                  dateStyle: 'short',
                  timeStyle: 'short',
                }).format(new Date(detail.updatedAt))}
              </dd>
            </div>
          )}
        </dl>
        {detail && (
          <div className="operator-map-summary-dispatches">
            <h3>Lực lượng điều phối ({detail.dispatches?.length ?? 0})</h3>
            {detail.dispatches?.length ? (
              detail.dispatches.map((dispatch) => (
                <div key={dispatch.id}>
                  <span>{dispatch.unit?.name ?? 'Chưa có thông tin lực lượng'}</span>
                  <DispatchStatusBadge status={dispatch.status} />
                </div>
              ))
            ) : (
              <p>Chưa có lệnh điều phối.</p>
            )}
          </div>
        )}
        {detail?.resolutionNote && (
          <div className="operator-map-summary-description">
            <h3>Kết quả xử lý</h3>
            <p>{detail.resolutionNote}</p>
          </div>
        )}
        {detail?.cancelReason && (
          <div className="operator-map-summary-description">
            <h3>Lý do hủy</h3>
            <p>{detail.cancelReason}</p>
          </div>
        )}
      </div>
      <footer>
        <Button variant="outline" asChild>
          <Link href={`/incidents/${encodeURIComponent(incident.id)}`}>Xem chi tiết</Link>
        </Button>
        {incident.allowedActions.includes('DISPATCH') && (
          <>
            <Button variant="outline" onClick={(event) => onSuggest(event.currentTarget)}>
              Gợi ý lực lượng
            </Button>
            <Button onClick={(event) => onDispatch(event.currentTarget)}>
              Điều phối lực lượng
            </Button>
          </>
        )}
      </footer>
    </section>
  );
}
