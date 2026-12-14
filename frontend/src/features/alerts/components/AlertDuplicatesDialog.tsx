'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { queryKeys } from '@/lib/query-keys';
import { apiClient } from '@/services/auth.service';

type Matches = {
  alerts: { id: string; description: string; distanceMeters: number }[];
  incidents: { id: string; code: string; title: string; distanceMeters: number }[];
};

export function AlertDuplicatesDialog({
  alert,
  close,
}: {
  alert: { id: string; description: string };
  close: () => void;
}) {
  const query = useQuery({
    queryKey: queryKeys.alerts.duplicates(alert.id),
    queryFn: ({ signal }) =>
      apiClient.request<Matches>(`/alerts/${alert.id}/check-duplicate`, { signal, notify: false }),
  });
  const found = query.data && query.data.alerts.length + query.data.incidents.length > 0;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Kiểm tra trùng</DialogTitle>
          <DialogDescription className="break-words">{alert.description}</DialogDescription>
        </DialogHeader>
        {query.isPending && <p role="status">Đang kiểm tra…</p>}
        {query.isError && (
          <div role="alert" className="flex items-center gap-3">
            <p>Không thể kiểm tra cảnh báo trùng.</p>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          </div>
        )}
        {query.isSuccess && !found && (
          <p role="status">Không tìm thấy cảnh báo hoặc sự cố tương đồng.</p>
        )}
        {query.isSuccess && found && (
          <div className="max-h-80 space-y-4 overflow-y-auto text-sm">
            {query.data.alerts.length > 0 && (
              <section>
                <h3 className="font-semibold">Cảnh báo</h3>
                <ul className="divide-y">
                  {query.data.alerts.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3 py-2">
                      <span className="break-words">{item.description}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {Math.round(item.distanceMeters)} m
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {query.data.incidents.length > 0 && (
              <section>
                <h3 className="font-semibold">Sự cố</h3>
                <ul className="divide-y">
                  {query.data.incidents.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3 py-2">
                      <Link className="break-words underline" href={`/incidents/${item.id}`}>
                        {item.code} · {item.title}
                      </Link>
                      <span className="shrink-0 text-muted-foreground">
                        {Math.round(item.distanceMeters)} m
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
