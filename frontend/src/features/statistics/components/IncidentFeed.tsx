'use client';

import { ChevronLeft, ChevronRight, ClipboardList, Download, Eye, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import type { IncidentSummary } from '@/types/incidents';
import { downloadIncidentsCsv } from '@/services/incident-export.service';
import { formatDateTimeVN } from '@/lib/datetime';

type IncidentFeedProps = {
  incidents: readonly IncidentSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  loading: boolean;
  error: boolean;
  priority: string;
  onPriorityChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onDetails: (incident: IncidentSummary) => void;
  onReset: () => void;
  onRetry: () => void;
};

export function IncidentFeed({
  incidents,
  total,
  page,
  limit,
  totalPages,
  loading,
  error,
  priority,
  onPriorityChange,
  onPageChange,
  onDetails,
  onReset,
  onRetry,
}: IncidentFeedProps) {
  return (
    <section
      className="dashboard-panel incident-feed"
      id="incident-feed"
      aria-labelledby="feed-title"
      style={{ minHeight: 0 }}
    >
      <div className="feed-header">
        <div>
          <h2 id="feed-title">
            <ClipboardList size={17} />
            Luồng sự cố &amp; điều phối trực tiếp<span className="feed-count">{total}</span>
          </h2>
          <p>Danh sách sự cố từ hệ thống. Mở chi tiết để kiểm tra và điều phối.</p>
        </div>
        <div className="feed-controls">
          <Select value={priority} onValueChange={onPriorityChange}>
            <SelectTrigger aria-label="Lọc mức độ sự cố" className="feed-priority-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tất cả mức độ</SelectItem>
              {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((value) => (
                <SelectItem value={value} key={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            title="Xuất các sự cố trên trang hiện tại"
            onClick={() => downloadIncidentsCsv(incidents)}
            disabled={loading || error || !incidents.length}
          >
            <Download size={14} />
            Xuất báo cáo
          </Button>
        </div>
      </div>
      {loading ? (
        <p role="status" className="p-5 text-sm text-muted-foreground">
          Đang tải sự cố…
        </p>
      ) : error ? (
        <div role="alert" className="flex items-center gap-3 p-5 text-sm">
          <p>Không tải được danh sách sự cố.</p>
          <Button variant="outline" onClick={onRetry}>
            Thử lại sự cố
          </Button>
        </div>
      ) : (
        <>
          <Table className="dashboard-feed-table" aria-label="Luồng sự cố điều hành">
            <TableHeader>
              <TableRow>
                {[
                  'MÃ SỰ CỐ',
                  'NỘI DUNG SỰ CỐ',
                  'MỨC ĐỘ',
                  'VỊ TRÍ',
                  'LỆNH HOẠT ĐỘNG',
                  'TRẠNG THÁI',
                  'THAO TÁC',
                ].map((label) => (
                  <TableHead key={label}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {incidents.length ? (
                incidents.map((item) => (
                  <TableRow key={item.id} data-priority={item.priority}>
                    <TableCell>
                      <strong className="incident-code">{item.code}</strong>
                      <time dateTime={item.createdAt}>{formatDateTimeVN(item.createdAt)}</time>
                    </TableCell>
                    <TableCell>
                      <strong className="incident-title">{item.title}</strong>
                      <small>{item.incidentType?.name ?? 'Chưa phân loại'}</small>
                    </TableCell>
                    <TableCell>
                      <SeverityBadge priority={item.priority} />
                    </TableCell>
                    <TableCell>
                      <span className="whitespace-normal break-words">
                        {item.locationDescription || 'Chưa có mô tả vị trí'}
                      </span>
                    </TableCell>
                    <TableCell>{item.activeDispatchesCount ?? '—'}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <IncidentStatusBadge status={item.status} />
                        {item.dispatchSlaBreachedAt && (
                          <Badge
                            variant="critical"
                            className="w-auto px-2"
                            title={`Quá hạn SLA điều phối lúc ${formatDateTimeVN(item.dispatchSlaBreachedAt)}`}
                          >
                            Quá hạn SLA
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="icon"
                        variant="outline"
                        aria-label={`Xem chi tiết ${item.code}`}
                        onClick={() => onDetails(item)}
                      >
                        <Eye size={14} />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7}>
                    <div className="dashboard-empty">
                      <Search size={24} />
                      <p>Không tìm thấy sự cố phù hợp.</p>
                      <Button variant="outline" onClick={onReset}>
                        Xóa bộ lọc
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <div className="feed-pagination">
            <p>
              Hiển thị{' '}
              <strong>
                {incidents.length
                  ? `${(page - 1) * limit + 1}–${(page - 1) * limit + incidents.length}`
                  : '0'}
              </strong>{' '}
              trong <strong>{total}</strong> sự cố · Xuất báo cáo gồm trang hiện tại.
            </p>
            <div>
              <Button
                variant="outline"
                size="icon"
                disabled={page <= 1}
                aria-label="Trang trước"
                onClick={() => onPageChange(page - 1)}
              >
                <ChevronLeft size={14} />
              </Button>
              <span className="px-2 text-xs">
                Trang {page} / {Math.max(1, totalPages)}
              </span>
              <Button
                variant="outline"
                size="icon"
                disabled={page >= totalPages}
                aria-label="Trang sau"
                onClick={() => onPageChange(page + 1)}
              >
                <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
