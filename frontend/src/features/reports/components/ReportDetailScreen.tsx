'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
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
      className="h-auto max-w-full rounded-lg"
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
        <Link href="/">Báo cáo của tôi</Link>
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
    <article className="space-y-4">
      <header className="reporter-report-card space-y-2 p-4">
        <Badge>{alertLabels[report.status]}</Badge>
        {report.priority && <SeverityBadge priority={report.priority} />}
        <h1 className="text-xl font-semibold">{title}</h1>
        <p>Mã báo cáo {report.id}</p>
        <p>
          Tiếp nhận <time dateTime={report.receivedAt}>{formatReportTime(report.receivedAt)}</time>
        </p>
      </header>
      <section className="reporter-report-card space-y-2 p-4">
        <h2 className="font-semibold">Thông tin phản ánh</h2>
        <p className="whitespace-pre-wrap">{body}</p>
        <p>{report.incidentType?.name ?? 'Chưa phân loại'}</p>
        {report.locationDescription && <p>{report.locationDescription}</p>}
        <p>
          {report.latitude}, {report.longitude}
        </p>
        {report.handledAt && <p>Cập nhật lúc {formatReportTime(report.handledAt)}</p>}
        {report.dismissReason && <p>Lý do loại bỏ · {report.dismissReason}</p>}
      </section>
      <section className="reporter-report-card space-y-2 p-4">
        <h2 className="font-semibold">Ảnh minh chứng</h2>
        {report.attachments.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {report.attachments.map((photo) => (
              <EvidencePhoto key={photo.id} reportId={report.id} photo={photo} />
            ))}
          </div>
        ) : (
          <p>Báo cáo chưa có ảnh đính kèm.</p>
        )}
      </section>
    </article>
  );
}
