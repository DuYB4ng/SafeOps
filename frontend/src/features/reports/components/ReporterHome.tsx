'use client';

import Link from 'next/link';
import {
  Camera,
  ArrowUpRight,
  Clock3,
  FilePlus2,
  LayoutGrid,
  List,
  MapPin,
  RefreshCcw,
  Search,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { useReportFilters } from '../hooks/useReportFilters';
import { formatReportTime } from '../presentation';
import { alertLabels, reportHeading } from '../report-view';

export function ReporterHome({ initialSearch = '' }: { initialSearch?: string }) {
  const filters = useReportFilters(initialSearch);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const { result, types } = filters;
  const reports = result.data?.data ?? [];
  const pages = result.data?.meta.totalPages ?? 0;
  return (
    <div className="reporter-home">
      <section className="reporter-hero">
        <div>
          <span className="reporter-hero-eyebrow">
            <ShieldCheck size={14} />
            KÊNH TIẾP NHẬN SỰ CỐ 24/7
          </span>
          <h1>
            Khởi hành động khẩn cấp
            <br />
            cứu nạn & an ninh
          </h1>
          <p>
            Phát hiện cháy nổ, mất an ninh hoặc tai nạn? Gửi vị trí GPS và hình ảnh cho Trực ban SOC
            / Ban Quản lý để được tiếp nhận và hỗ trợ.
          </p>
        </div>
        <div className="reporter-hero-actions">
          <Link className="reporter-hero-primary" href="/new?urgency=CRITICAL">
            <Siren size={19} />
            Báo cáo sự cố khẩn cấp
          </Link>
          <Link className="reporter-hero-secondary" href="/new#evidence">
            <Camera size={16} />
            Chụp ảnh thực địa
          </Link>
        </div>
      </section>
      <section className="reporter-filters" aria-label="Bộ lọc báo cáo">
        <div className="reporter-status-tabs">
          {Object.entries({ ALL: 'Tất cả', ...alertLabels }).map(([status, label]) => (
            <Button
              key={status}
              variant="ghost"
              aria-pressed={filters.status === status}
              onClick={() => filters.changeFilter('status', status)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="reporter-filter-controls">
          <div className="reporter-search">
            <Search size={15} />
            <Input
              aria-label="Tìm báo cáo của tôi"
              value={filters.search}
              maxLength={200}
              onChange={(event) => filters.changeFilter('search', event.target.value)}
              placeholder="Tìm mã số, mô tả hoặc vị trí…"
            />
          </div>
          <Select
            value={filters.category}
            onValueChange={(value) => filters.changeFilter('category', value)}
          >
            <SelectTrigger aria-label="Loại sự cố">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tất cả loại sự cố</SelectItem>
              {types.data?.map((type) => (
                <SelectItem key={type.id} value={type.id}>
                  {type.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="date"
            aria-label="Từ ngày"
            value={filters.startDate}
            onChange={(event) => filters.changeFilter('startDate', event.target.value)}
          />
          <Input
            type="date"
            aria-label="Đến ngày"
            value={filters.endDate}
            onChange={(event) => filters.changeFilter('endDate', event.target.value)}
          />
          <Button
            variant="outline"
            size="icon"
            aria-label="Đặt lại bộ lọc báo cáo"
            onClick={filters.resetFilters}
          >
            <RefreshCcw size={15} />
          </Button>
        </div>
        {filters.dateError && (
          <p role="alert" className="reporter-form-error">
            Ngày bắt đầu cần trước hoặc bằng ngày kết thúc.
          </p>
        )}
      </section>
      <section id="my-reports" aria-labelledby="my-reports-title">
        <div className="reporter-list-heading">
          <h2 id="my-reports-title">
            Báo cáo của tôi {result.data && <span>{result.data.meta.total}</span>}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="reporter-view-toggle" role="group" aria-label="Chế độ xem báo cáo">
              <Button
                variant="ghost"
                aria-pressed={view === 'grid'}
                onClick={() => setView('grid')}
              >
                <LayoutGrid size={15} /> Dạng lưới
              </Button>
              <Button
                variant="ghost"
                aria-pressed={view === 'list'}
                onClick={() => setView('list')}
              >
                <List size={15} /> Dạng danh sách
              </Button>
            </div>
            <Link className="reporter-new-link" href="/new">
              <FilePlus2 size={14} /> Gửi phản ánh mới
            </Link>
          </div>
        </div>
        {!filters.dateError && result.isPending && <p role="status">Đang tải báo cáo…</p>}
        {!filters.dateError && result.isError && (
          <div role="alert">
            <p>Chưa tải được báo cáo.</p>
            <Button onClick={() => void result.refetch()}>Thử lại</Button>
          </div>
        )}
        {!filters.dateError && result.isSuccess && (
          <>
            {reports.length === 0 && <p>Không tìm thấy báo cáo.</p>}
            <div className="reporter-card-grid" data-view={view}>
              {reports.map((report) => (
                <article
                  className="reporter-live-card flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
                  key={report.id}
                >
                  <div className="col-span-full flex items-start justify-between gap-2">
                    <h3 className="min-w-0 flex-1 break-words text-lg font-semibold leading-7 hover:text-primary">
                      <Link href={`/${report.id}`}>{reportHeading(report.description)}</Link>
                    </h3>
                    {report.priority && (
                      <SeverityBadge priority={report.priority} className="mt-0.5 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {report.incidentType?.name ?? 'Chưa phân loại'}
                  </p>
                  {report.locationDescription && (
                    <p className="flex items-start gap-2 text-sm leading-6 text-muted-foreground">
                      <MapPin className="mt-1 shrink-0" size={14} />{' '}
                      <span className="break-words">{report.locationDescription}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 size={14} />
                      <time dateTime={report.receivedAt}>
                        {formatReportTime(report.receivedAt)}
                      </time>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Camera size={14} />
                      {report.attachments.length} ảnh đính kèm
                    </span>
                  </div>
                  <footer className="col-span-full mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <Badge className="w-auto px-2.5">{alertLabels[report.status]}</Badge>
                    <Link
                      className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                      href={`/${report.id}`}
                    >
                      Xem chi tiết
                      <ArrowUpRight size={16} />
                    </Link>
                  </footer>
                </article>
              ))}
            </div>
            {(pages > 1 || filters.page > 1) && (
              <nav className="mt-4 flex items-center gap-2" aria-label="Phân trang báo cáo">
                <Button
                  variant="outline"
                  disabled={filters.page === 1}
                  onClick={() => filters.setPage(filters.page - 1)}
                >
                  Trước
                </Button>
                <span>
                  Trang {filters.page} / {Math.max(pages, 1)}
                </span>
                <Button
                  variant="outline"
                  disabled={filters.page >= pages}
                  onClick={() => filters.setPage(filters.page + 1)}
                >
                  Sau
                </Button>
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}
