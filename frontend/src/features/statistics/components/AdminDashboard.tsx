'use client';

import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Command, Search, Siren, X } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useKeyboardShortcut } from '@/hooks/useKeyboardShortcut';
import { useAuth } from '@/hooks/useAuth';
import { canAccessRoute } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';
import { incidentsReadApi } from '@/services/incidents-read.service';
import type { IncidentPriority } from '@/types/enums';
import { statisticsApi } from '../api';
import { DashboardMetrics } from './DashboardMetrics';
import { DashboardMap } from './DashboardMap';
import { IncidentFeed } from './IncidentFeed';

export function AdminDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('ALL');
  const [page, setPage] = useState(1);
  const filters = {
    page,
    limit: 10,
    search: search.trim() || undefined,
    priority: priority === 'ALL' ? undefined : (priority as IncidentPriority),
  };
  const overview = useQuery({
    queryKey: queryKeys.dashboard.summary(),
    queryFn: ({ signal }) => statisticsApi.overview(signal),
    retry: false,
  });
  const incidents = useQuery({
    queryKey: queryKeys.incidents.list(filters),
    queryFn: ({ signal }) => incidentsReadApi.page(filters, signal),
  });
  useKeyboardShortcut('k', () => searchInput.current?.focus(), {
    ctrlOrMeta: true,
    preventDefault: true,
  });
  function resetFilters() {
    setSearch('');
    setPriority('ALL');
    setPage(1);
  }
  return (
    <AppShell
      title="Tổng quan điều hành SafeOps"
      headerSearch={
        <div className="dashboard-search">
          <Search size={14} aria-hidden="true" />
          <Input
            ref={searchInput}
            aria-label="Tìm mã, tiêu đề hoặc vị trí sự cố"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Tìm mã, tiêu đề, vị trí sự cố…"
          />
          {search && (
            <button type="button" aria-label="Xóa tìm kiếm" onClick={resetFilters}>
              <X size={13} />
            </button>
          )}
          <kbd>
            <Command size={10} /> K
          </kbd>
        </div>
      }
      headerActions={
        user && canAccessRoute(user.role, '/alerts') ? (
          <Button
            className="dashboard-sos"
            size="sm"
            onClick={() => router.push('/alerts?manual=1')}
          >
            <Siren size={14} />
            SOS
          </Button>
        ) : undefined
      }
    >
      <h1 className="sr-only">Tổng quan điều hành SafeOps</h1>
      <DashboardMetrics
        data={overview.data}
        loading={overview.isPending}
        error={overview.isError}
        role={user?.role}
        onRetry={() => void overview.refetch()}
      />
      <DashboardMap />
      <IncidentFeed
        incidents={incidents.isError ? [] : (incidents.data?.data ?? [])}
        total={incidents.isError ? 0 : (incidents.data?.meta.total ?? 0)}
        page={page}
        limit={10}
        totalPages={incidents.data?.meta.totalPages ?? 0}
        loading={incidents.isPending}
        error={incidents.isError}
        priority={priority}
        onPriorityChange={(value) => {
          setPriority(value);
          setPage(1);
        }}
        onPageChange={setPage}
        onReset={resetFilters}
        onRetry={() => void incidents.refetch()}
        onDetails={(item) => router.push(`/incidents/${item.id}`)}
      />
    </AppShell>
  );
}
