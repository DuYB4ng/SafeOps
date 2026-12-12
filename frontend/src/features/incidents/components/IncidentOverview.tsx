'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { UnitSuggestionsDialog } from '@/components/common/UnitSuggestionsDialog';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { incidentsReadApi } from '@/services/incidents-read.service';
import { queryKeys } from '@/lib/query-keys';

export function IncidentOverview({ id }: { id?: string }) {
  const [open, setOpen] = useState(false);
  const list = useQuery({
    queryKey: queryKeys.incidents.list({ limit: 100 }),
    queryFn: incidentsReadApi.list,
    enabled: !id,
  });
  const detail = useQuery({
    queryKey: queryKeys.incidents.detail(id ?? ''),
    queryFn: () => incidentsReadApi.detail(id!),
    enabled: !!id,
  });
  const query = {
    isPending: id ? detail.isPending : list.isPending,
    isError: id ? detail.isError : list.isError,
    error: id ? detail.error : list.error,
    refetch: () => (id ? detail.refetch() : list.refetch()),
    data: id ? (detail.data ? [detail.data] : undefined) : list.data?.data,
  };
  return (
    <AppShell title="Sự cố">
      <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
        <h1 className="text-2xl font-semibold">{id ? 'Chi tiết sự cố' : 'Danh sách sự cố'}</h1>
        {query.isPending && <p role="status">Đang tải sự cố...</p>}
        {query.isError && (
          <div role="alert">
            <p>{query.error?.message}</p>
            <Button onClick={() => void query.refetch()}>Thử lại</Button>
          </div>
        )}
        {query.data?.length === 0 && <p>Chưa có sự cố.</p>}
        {query.data?.map((item) => (
          <article key={item.id} className="space-y-3 rounded-xl border border-border bg-card p-5">
            <Link className="font-semibold underline" href={`/incidents/${item.id}`}>
              {item.code} · {item.title}
            </Link>
            <div className="flex gap-2">
              <SeverityBadge priority={item.priority} />
              <IncidentStatusBadge status={item.status} />
            </div>
            <p>{item.locationDescription || `${item.latitude}, ${item.longitude}`}</p>
            {'description' in item && <p>{String(item.description ?? '')}</p>}
            {'allowedActions' in item &&
              Array.isArray(item.allowedActions) &&
              item.allowedActions.includes('DISPATCH') && (
                <>
                  <Button onClick={() => setOpen(true)}>Gợi ý lực lượng</Button>
                  <UnitSuggestionsDialog
                    incident={{
                      id: item.id,
                      code: item.code,
                      location: item.locationDescription ?? '',
                      allowedActions: item.allowedActions as string[],
                    }}
                    open={open}
                    onOpenChange={setOpen}
                  />
                </>
              )}
          </article>
        ))}
      </main>
    </AppShell>
  );
}
