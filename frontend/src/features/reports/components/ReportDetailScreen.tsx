'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Camera, Clock3, FileText, MapPin } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import { incidentsReadApi } from '@/services/incidents-read.service';
import { formatDateTimeVN } from '@/lib/datetime';
import { INCIDENT_STATUS_LABELS } from '@/lib/incident-labels';
import type { LiveReport } from '@/types/reports';
import { reportApi } from '../api';
import { formatReportTime } from '../presentation';
import { alertLabels, reportHeading } from '../report-view';

function EvidencePhoto({
  reportId,
  photo,
}: {
  reportId: string;
  photo: LiveReport['attachments'][number];
}) {
  const { user } = useAuth();
  const [src, setSrc] = useState<string>();
  const image = useQuery({
    queryKey: [...queryKeys.reports.detail(reportId), user?.id, 'image', photo.id],
    queryFn: ({ signal }) => reportApi.image(photo.id, signal),
    enabled: Boolean(user),
    retry: false,
  });
  useEffect(() => {
    if (!image.data) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setSrc(reader.result);
    };
    reader.readAsDataURL(image.data);
    return () => {
      reader.onload = null;
      if (reader.readyState === FileReader.LOADING) reader.abort();
    };
  }, [image.data]);
  if (image.isError)
    return (
      <p>
        Chưa thể tải ảnh {photo.originalName}.{' '}
        <Button variant="link" onClick={() => void image.refetch()}>
          Thử lại
        </Button>
      </p>
    );
  if (!src) return <p role="status">Đang tải ảnh…</p>;
  return (
    <Image
      src={src}
      alt={photo.originalName}
      width={320}
      height={220}
      unoptimized
      className="h-56 w-full rounded-xl border border-border bg-muted object-contain"
    />
  );
}

export function ReportDetailScreen({ reportId }: { reportId: string }) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: [...queryKeys.reports.detail(reportId), user?.id],
    queryFn: ({ signal }) => reportApi.detail(reportId, signal),
    enabled: Boolean(user),
    retry: false,
  });
  return (
    <div className="reporter-create">
      <nav className="reporter-breadcrumb" aria-label="Đường dẫn">
        <Link href="/" className="safeops-back-control">
          <ArrowLeft size={14} /> Báo cáo của tôi
        </Link>
        <span>/ Chi tiết báo cáo</span>
      </nav>
      {query.isPending && <p role="status">Đang tải báo cáo…</p>}
      {query.isError &&
        (query.error instanceof ApiError && [400, 404].includes(query.error.statusCode) ? (
          <p role="alert">Không tìm thấy báo cáo.</p>
        ) : (
          <div role="alert">
            <p>Chưa tải được báo cáo.</p>
            <Button onClick={() => void query.refetch()}>Thử lại</Button>
          </div>
        ))}
      {query.data && <ReportContent key={query.data.id} report={query.data} />}
    </div>
  );
}

function ReportContent({ report }: { report: LiveReport }) {
  const title = reportHeading(report.description);
  const body = report.description.startsWith(`${title}\n\n`)
    ? report.description.slice(title.length + 2)
    : report.description;
  return (
    <article className="reporter-live-detail space-y-5">
      <header className="reporter-live-panel border-t-4 border-t-primary">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Trạng thái tiếp nhận</span>
          <Badge>{alertLabels[report.status]}</Badge>
          {report.priority && <SeverityBadge priority={report.priority} />}
        </div>
        <h1 className="mt-4 break-words text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 break-all text-xs text-muted-foreground">Mã báo cáo: {report.id}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <Clock3 size={16} />
            <time dateTime={report.receivedAt}>{formatReportTime(report.receivedAt)}</time>
          </span>
          <span>{report.incidentType?.name ?? 'Chưa phân loại'}</span>
          <span className="inline-flex items-center gap-2">
            <Camera size={16} />
            {report.attachments.length} ảnh minh chứng
          </span>
        </div>
      </header>
      {report.incidentId && <ReportResolution incidentId={report.incidentId} />}
      <div className="reporter-live-panel grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-8">
        <section className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <FileText size={18} className="text-primary" />
            Thông tin phản ánh
          </h2>
          <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7">{body}</p>
          {report.handledAt && (
            <p className="mt-4 text-xs text-muted-foreground">
              Cập nhật lúc {formatReportTime(report.handledAt)}
            </p>
          )}
          {report.dismissReason && (
            <p className="mt-4 rounded-lg bg-muted p-3 text-sm">
              Lý do loại bỏ: {report.dismissReason}
            </p>
          )}
          <div className="mt-6 border-t border-border pt-5">
            <ReportEvidence report={report} />
          </div>
        </section>
        <section className="min-w-0 border-t border-border pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <MapPin size={18} className="text-primary" />
            Vị trí sự cố
          </h2>
          <div className="mt-4 overflow-hidden rounded-xl" style={{ height: 220 }}>
            <LocationPickerMap value={report} readOnly height={220} zoom={16} />
          </div>
          <dl className="mt-4 space-y-4 text-sm">
            <div>
              <dt className="mb-1 text-xs text-muted-foreground">Địa chỉ / vị trí chi tiết</dt>
              <dd className="break-words leading-6">
                {report.locationDescription || 'Chưa cung cấp địa chỉ'}
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-xs text-muted-foreground">Tọa độ</dt>
              <dd>
                {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
              </dd>
            </div>
          </dl>
          <a
            className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
            href={`https://www.openstreetmap.org/?mlat=${report.latitude}&mlon=${report.longitude}#map=18/${report.latitude}/${report.longitude}`}
            target="_blank"
            rel="noreferrer"
          >
            Xem vị trí trên bản đồ ↗
          </a>
        </section>
      </div>
    </article>
  );
}

function ReportResolution({ incidentId }: { incidentId: string }) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: [...queryKeys.incidents.detail(incidentId), 'reporter', user?.id],
    queryFn: ({ signal }) => incidentsReadApi.detail(incidentId, { signal, notify: false }),
    enabled: user?.role === 'REPORTER',
    retry: false,
  });
  const unavailable =
    query.error instanceof ApiError && [403, 404].includes(query.error.statusCode);
  return (
    <section className="reporter-live-panel space-y-4" aria-label="Tiến độ và kết quả xử lý">
      <h2 className="text-base font-semibold">Tiến độ và kết quả xử lý</h2>
      {query.isPending && <p role="status">Đang tải thông tin xử lý…</p>}
      {query.isError && (
        <div role="alert" className="space-y-2 text-sm">
          <p>
            {unavailable ? 'Thông tin xử lý chưa khả dụng.' : 'Không tải được thông tin xử lý.'}
          </p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {query.data && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium">{query.data.code}</span>
            <IncidentStatusBadge
              status={query.data.status}
              label={INCIDENT_STATUS_LABELS[query.data.status]}
            />
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {(
              [
                ['Đã xác nhận', query.data.confirmedAt],
                ['Hoàn tất xử lý', query.data.resolvedAt],
                ['Đóng hồ sơ', query.data.closedAt],
              ] as const
            )
              .filter(([, at]) => at)
              .map(([label, at]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="mt-1">{formatDateTimeVN(at!)}</dd>
                </div>
              ))}
          </dl>
          {query.data.resolutionNote && (
            <div className="rounded-lg bg-muted p-4 text-sm">
              <h3 className="font-semibold">Kết quả xử lý</h3>
              <p className="mt-2 whitespace-pre-wrap break-words leading-6">
                {query.data.resolutionNote}
              </p>
            </div>
          )}
          {query.data.cancelReason && (
            <p className="whitespace-pre-wrap break-words text-sm">
              Lý do hủy: {query.data.cancelReason}
            </p>
          )}
          {!query.data.resolutionNote && !query.data.cancelReason && (
            <p className="text-sm text-muted-foreground">Chưa có kết quả xử lý được cập nhật.</p>
          )}
        </>
      )}
    </section>
  );
}

function ReportEvidence({ report }: { report: LiveReport }) {
  return (
    <section>
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
        <Camera size={18} className="text-primary" />
        Ảnh minh chứng{' '}
        <span className="text-sm font-normal text-muted-foreground">
          ({report.attachments.length})
        </span>
      </h2>
      {report.attachments.length ? (
        <div
          className={report.attachments.length === 1 ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-2'}
        >
          {report.attachments.map((photo) => (
            <figure key={photo.id} className="min-w-0 space-y-2">
              <EvidencePhoto reportId={report.id} photo={photo} />
              <figcaption className="break-words text-xs text-muted-foreground">
                {photo.originalName}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
          <Camera size={28} aria-hidden="true" />
          <p>Báo cáo chưa có ảnh đính kèm.</p>
        </div>
      )}
    </section>
  );
}
