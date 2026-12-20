'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Map, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { queryKeys } from '@/lib/query-keys';
import { incidentMapView, unitMapViews } from '@/lib/map/live-map';
import { incidentsReadApi } from '@/services/incidents-read.service';
import { unitsApi } from '@/services/units.service';

const MapCanvas = dynamic(() => import('@/components/common/OperationalMapCanvas'), {
  ssr: false,
  loading: () => (
    <p role="status" className="p-6 text-sm text-muted-foreground">
      Đang tải bản đồ…
    </p>
  ),
});

export function DashboardMap() {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showUnits, setShowUnits] = useState(true);
  const incidents = useQuery({
    queryKey: queryKeys.incidents.list({ limit: 100 }),
    queryFn: incidentsReadApi.list,
  });
  const units = useQuery({
    queryKey: queryKeys.units.list({ limit: 100 }),
    queryFn: () => unitsApi.list({ limit: 100 }),
  });
  const selected = incidents.data?.data.find((item) => item.id === selectedId);
  const loading = incidents.isPending || units.isPending;
  const error = incidents.isError || units.isError;
  return (
    <section className="dashboard-panel space-y-3" aria-label="Bản đồ điều hành trực tuyến">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Map size={18} className="text-primary" />
            Bản đồ điều hành trực tuyến
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Vị trí sự cố và lực lượng từ hệ thống.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            aria-pressed={showUnits}
            onClick={() => setShowUnits((value) => !value)}
          >
            Lực lượng
          </Button>
          <Button size="sm" variant="outline" onClick={() => router.push('/map')}>
            Mở bản đồ đầy đủ
          </Button>
        </div>
      </header>
      {loading ? (
        <p role="status" className="p-6 text-sm text-muted-foreground">
          Đang tải dữ liệu bản đồ…
        </p>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm"
        >
          <p>Không tải được dữ liệu bản đồ.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void incidents.refetch();
              void units.refetch();
            }}
          >
            Thử lại bản đồ
          </Button>
        </div>
      ) : (
        <div
          className="operator-map-stage relative isolate overflow-hidden rounded-xl"
          style={{ height: 430 }}
        >
          <MapCanvas
            incidents={incidents.data?.data.map(incidentMapView) ?? []}
            units={unitMapViews(units.data?.data ?? [])}
            showUnits={showUnits}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onUnitSelect={() => router.push('/units')}
            fitOnLoad
          />
          {selected && (
            <aside
              className="absolute bottom-4 left-4 z-30 grid w-72 max-w-[calc(100%-2rem)] gap-2 rounded-xl border border-border bg-card p-4 text-foreground shadow-lg"
              aria-label="Sự cố đã chọn trên bản đồ"
            >
              <div className="flex items-start justify-between gap-2">
                <strong className="break-words text-sm">
                  {selected.code} · {selected.title}
                </strong>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Đóng tóm tắt sự cố"
                  onClick={() => setSelectedId(null)}
                >
                  <X size={14} />
                </Button>
              </div>
              <IncidentStatusBadge status={selected.status} />
              <p className="text-xs text-muted-foreground">
                {selected.locationDescription || 'Chưa có mô tả vị trí'}
              </p>
              <Link
                className="text-xs font-semibold text-primary underline"
                href={`/incidents/${selected.id}`}
              >
                Xem chi tiết sự cố
              </Link>
            </aside>
          )}
        </div>
      )}
      {!loading && !error && (
        <footer className="flex flex-wrap justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <span>
            {incidents.data?.data.length ?? 0} sự cố · {units.data?.data.length ?? 0} lực lượng
            trong trang bản đồ
          </span>
          <span>Hiển thị tối đa 100 sự cố và 100 lực lượng; chỉ lực lượng có tọa độ có ghim.</span>
        </footer>
      )}
    </section>
  );
}
