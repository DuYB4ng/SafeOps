'use client';

import { Clock3, MapPin, Navigation, RotateCcw, X } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { DispatchStatusBadge } from '@/components/common/DispatchStatusBadge';
import type { MapIncident, MapUnit } from '@/types/map';
import type { IncidentDetail } from '@/types/incidents';
import type { CongestionLevel, MapActiveRoute } from '@/types/routing';

import { mapStatusLabels, mapUnitLabels } from '../presentation';

const ACTIVE_DISPATCH_STATUSES = new Set(['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ON_SCENE']);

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

export function MapIncidentSummary({
  incident,
  detail,
  loading,
  units,
  routeUnitId,
  onSelectRouteUnit,
  activeRoute,
  routeLoading,
  routeError,
  onRetryRoute,
  onClose,
  onSuggest,
  onDispatch,
}: {
  incident: MapIncident;
  detail?: IncidentDetail;
  loading?: boolean;
  units: readonly MapUnit[];
  routeUnitId: string | null;
  onSelectRouteUnit: (unitId: string | null) => void;
  activeRoute: MapActiveRoute | null;
  routeLoading?: boolean;
  routeError?: string | null;
  onRetryRoute: () => void;
  onClose: () => void;
  onSuggest: (trigger: HTMLButtonElement) => void;
  onDispatch: (trigger: HTMLButtonElement) => void;
}) {
  const status = mapStatusLabels[incident.status];
  const sortedUnits = [...units].sort((a, b) => {
    const rank = { AVAILABLE: 0, BUSY: 1, OFFLINE: 2 } as const;
    return rank[a.status] - rank[b.status] || a.name.localeCompare(b.name, 'vi');
  });
  const unitCoordinatesById = new Set(units.map((unit) => unit.id));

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
              detail.dispatches.map((dispatch) => {
                const dispatchUnitId = dispatch.unit?.id ?? null;
                const canRouteDispatch =
                  Boolean(dispatchUnitId && unitCoordinatesById.has(dispatchUnitId)) &&
                  ACTIVE_DISPATCH_STATUSES.has(dispatch.status);
                const isActiveDispatchRoute =
                  Boolean(dispatchUnitId) && routeUnitId === dispatchUnitId;
                return (
                  <div key={dispatch.id}>
                    <span>{dispatch.unit?.name ?? 'Chưa có thông tin lực lượng'}</span>
                    <div className="operator-map-dispatch-actions">
                      {canRouteDispatch && dispatchUnitId && (
                        <Button
                          type="button"
                          size="sm"
                          variant={isActiveDispatchRoute ? 'default' : 'outline'}
                          className="h-6 px-2 text-[11px]"
                          aria-pressed={isActiveDispatchRoute}
                          onClick={() =>
                            onSelectRouteUnit(isActiveDispatchRoute ? null : dispatchUnitId)
                          }
                        >
                          <Navigation size={11} aria-hidden="true" />
                          {isActiveDispatchRoute ? 'Đang vẽ' : 'Lộ trình'}
                        </Button>
                      )}
                      <DispatchStatusBadge status={dispatch.status} />
                    </div>
                  </div>
                );
              })
            ) : (
              <p>Chưa có lệnh điều phối.</p>
            )}
          </div>
        )}

        <div className="operator-map-routing-panel">
          <h3>
            <Navigation size={13} aria-hidden="true" />
            Dẫn đường giao thông thời gian thực
          </h3>
          {sortedUnits.length > 0 ? (
            <Select
              value={routeUnitId ?? 'NONE'}
              onValueChange={(value) => onSelectRouteUnit(value === 'NONE' ? null : value)}
            >
              <SelectTrigger aria-label="Chọn lực lượng xem lộ trình">
                <SelectValue placeholder="Chọn lực lượng để ước lượng ETA…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Chọn lực lượng để xem lộ trình &amp; ETA…</SelectItem>
                {sortedUnits.map((unit) => (
                  <SelectItem key={unit.id} value={unit.id}>
                    {unit.name} · {mapUnitLabels[unit.status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="text-xs text-muted-foreground">
              Chưa có lực lượng nào cập nhật tọa độ trên bản đồ để tính lộ trình.
            </p>
          )}

          {routeLoading && (
            <p role="status" className="text-xs text-muted-foreground">
              Đang tính lộ trình theo giao thông thời gian thực…
            </p>
          )}

          {routeError && !routeLoading && (
            <div role="alert" className="operator-map-route-error">
              <p>{routeError}</p>
              <div>
                <Button type="button" size="sm" variant="outline" onClick={onRetryRoute}>
                  <RotateCcw size={12} aria-hidden="true" />
                  Thử lại
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => onSelectRouteUnit(null)}
                >
                  Đóng lộ trình
                </Button>
              </div>
            </div>
          )}

          {activeRoute && !routeLoading && !routeError && (
            <div className="operator-map-route-card" data-testid="map-live-route-card">
              <div className="operator-map-route-card-header">
                <strong>
                  {activeRoute.unitName} → #{activeRoute.incidentCode}
                </strong>
                <Badge
                  variant={CONGESTION_BADGES[activeRoute.directions.congestionLevel].variant}
                  className="w-auto px-2"
                >
                  {CONGESTION_BADGES[activeRoute.directions.congestionLevel].label}
                </Badge>
              </div>
              <dl className="operator-map-route-metrics">
                <div>
                  <dt>Quãng đường</dt>
                  <dd>{formatRouteDistance(activeRoute.directions.distanceMeters)}</dd>
                </div>
                <div>
                  <dt>ETA thực tế</dt>
                  <dd>{formatRouteDuration(activeRoute.directions.travelTimeSeconds)}</dd>
                </div>
                <div>
                  <dt>Trễ giao thông</dt>
                  <dd>
                    {activeRoute.directions.trafficDelaySeconds >= 60
                      ? `+${Math.round(activeRoute.directions.trafficDelaySeconds / 60)} phút`
                      : 'Không đáng kể'}
                  </dd>
                </div>
              </dl>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="justify-self-start text-xs"
                onClick={() => onSelectRouteUnit(null)}
              >
                <X size={12} aria-hidden="true" />
                Xóa lộ trình trên bản đồ
              </Button>
            </div>
          )}
        </div>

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
