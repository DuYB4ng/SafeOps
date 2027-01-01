'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Plus,
  Radio,
  RotateCcw,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { MarqueeBadge } from '@/components/common/MarqueeBadge';
import { SeverityBadge } from '@/components/common/SeverityBadge';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN } from '@/lib/datetime';
import { canMutateIncidents } from '@/lib/permissions';
import { downloadIncidentsCsv } from '@/services/incident-export.service';
import type { IncidentPriority, IncidentStatus } from '@/types/enums';
import { useActiveIncidentTypes, useIncidentMutations, useIncidents } from '../hooks/useIncidents';
import {
  INCIDENT_PRIORITIES,
  INCIDENT_PRIORITY_LABELS,
  INCIDENT_STATUSES,
  INCIDENT_STATUS_LABELS,
} from '../schemas';
import { IncidentFormDialog } from './IncidentFormDialog';

const PAGE_LIMIT = 20;

export function IncidentsListScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const role = user?.role ?? 'OPERATOR';
  const canCreate = canMutateIncidents(role);

  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | IncidentStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | IncidentPriority>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const dateRangeInvalid = Boolean(startDate && endDate && startDate > endDate);

  const queryParams = useMemo(
    () => ({
      page,
      limit: PAGE_LIMIT,
      ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
      ...(priorityFilter !== 'ALL' ? { priority: priorityFilter } : {}),
      ...(typeFilter !== 'ALL' ? { typeId: typeFilter } : {}),
      ...(searchInput.trim() ? { search: searchInput.trim() } : {}),
      ...(!dateRangeInvalid && startDate ? { startDate: `${startDate}T00:00:00.000Z` } : {}),
      ...(!dateRangeInvalid && endDate ? { endDate: `${endDate}T23:59:59.999Z` } : {}),
    }),
    [
      page,
      statusFilter,
      priorityFilter,
      typeFilter,
      searchInput,
      startDate,
      endDate,
      dateRangeInvalid,
    ],
  );

  const incidentsQuery = useIncidents(queryParams);
  const typesQuery = useActiveIncidentTypes(true);
  const mutations = useIncidentMutations();

  const items = incidentsQuery.data?.data ?? [];
  const meta = incidentsQuery.data?.meta;

  const hasFilters = Boolean(
    searchInput ||
    statusFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    startDate ||
    endDate,
  );

  function resetFilters() {
    setSearchInput('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setTypeFilter('ALL');
    setStartDate('');
    setEndDate('');
    setPage(1);
  }

  return (
    <AppShell title="Quản lý sự cố">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="flex items-center gap-2 text-2xl font-semibold text-foreground">
                <Radio className="size-6 text-primary" aria-hidden="true" />
                Quản lý sự cố
              </h1>
              {role === 'ADMIN' && (
                <Badge variant="secondary" className="w-auto px-2.5">
                  Chế độ chỉ đọc (ADMIN)
                </Badge>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={items.length === 0}
              onClick={() => downloadIncidentsCsv(items)}
            >
              <Download className="size-4" aria-hidden="true" />
              Xuất CSV
            </Button>
            {canCreate && (
              <Button type="button" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Tạo sự cố trực tiếp
              </Button>
            )}
          </div>
        </div>

        <section
          aria-label="Bộ lọc sự cố"
          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                aria-label="Tìm kiếm sự cố"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm theo mã sự cố (INC-YYYYMMDD-NNNN) hoặc tiêu đề..."
                className="pl-9"
              />
            </div>

            <div className="w-full sm:w-44">
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value as 'ALL' | IncidentStatus);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Lọc trạng thái sự cố">
                  <SelectValue placeholder="Tất cả trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                  {INCIDENT_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {INCIDENT_STATUS_LABELS[st]} ({st})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-44">
              <Select
                value={priorityFilter}
                onValueChange={(value) => {
                  setPriorityFilter(value as 'ALL' | IncidentPriority);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Lọc mức ưu tiên">
                  <SelectValue placeholder="Tất cả mức độ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả mức độ</SelectItem>
                  {INCIDENT_PRIORITIES.map((prio) => (
                    <SelectItem key={prio} value={prio}>
                      {INCIDENT_PRIORITY_LABELS[prio]} ({prio})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-52">
              <Select
                value={typeFilter}
                onValueChange={(value) => {
                  setTypeFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Lọc loại sự cố">
                  <SelectValue placeholder="Tất cả loại sự cố" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả loại sự cố</SelectItem>
                  {(typesQuery.data ?? []).map((type) => (
                    <SelectItem key={type.id} value={type.id}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <label className="inline-flex items-center gap-1.5">
                <span>Từ ngày:</span>
                <Input
                  type="date"
                  aria-label="Từ ngày"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-40 text-xs"
                />
              </label>
              <label className="inline-flex items-center gap-1.5">
                <span>Đến ngày:</span>
                <Input
                  type="date"
                  aria-label="Đến ngày"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 w-40 text-xs"
                />
              </label>
              {dateRangeInvalid && (
                <span role="alert" className="font-medium text-destructive">
                  Ngày bắt đầu không được lớn hơn ngày kết thúc.
                </span>
              )}
            </div>

            {hasFilters && (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Đặt lại bộ lọc
              </Button>
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-card">
          {incidentsQuery.isPending ? (
            <div className="p-10 text-center text-sm text-muted-foreground" role="status">
              Đang tải danh sách sự cố...
            </div>
          ) : incidentsQuery.isError ? (
            <div className="flex flex-col items-center gap-3 p-10 text-center" role="alert">
              <p className="text-sm font-medium text-destructive">
                {incidentsQuery.error instanceof Error
                  ? incidentsQuery.error.message
                  : 'Không thể tải danh sách sự cố.'}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void incidentsQuery.refetch()}
              >
                Thử lại
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              {hasFilters
                ? 'Không tìm thấy sự cố nào khớp với bộ lọc hiện tại.'
                : 'Chưa có sự cố nào trong phạm vi quyền của bạn.'}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mã &amp; Tiêu đề</TableHead>
                      <TableHead>Loại sự cố</TableHead>
                      <TableHead>Mức độ</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Vị trí</TableHead>
                      <TableHead className="text-center">Lệnh active</TableHead>
                      <TableHead>Thời gian tạo</TableHead>
                      <TableHead className="text-right">Chi tiết</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            <Link
                              href={`/incidents/${item.id}`}
                              className="font-mono text-xs font-semibold text-primary hover:underline"
                            >
                              {item.code}
                            </Link>
                            <Link
                              href={`/incidents/${item.id}`}
                              className="line-clamp-1 font-medium text-foreground hover:text-primary"
                            >
                              {item.title}
                            </Link>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {item.incidentType ? (
                            <MarqueeBadge
                              variant="outline"
                              label={item.incidentType.name}
                              className="max-w-[168px]"
                            />
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <SeverityBadge priority={item.priority} />
                        </TableCell>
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
                        <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                          {item.locationDescription ||
                            `${item.latitude.toFixed(4)}, ${item.longitude.toFixed(4)}`}
                        </TableCell>
                        <TableCell className="text-center text-xs font-medium">
                          {item.activeDispatchesCount ?? 0}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTimeVN(item.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/incidents/${item.id}`} aria-label={`Xem ${item.code}`}>
                              <Eye className="size-3.5" aria-hidden="true" />
                              Xem
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {meta && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                  <span>
                    Trang {meta.page}/{Math.max(meta.totalPages, 1)} · Tổng {meta.total} sự cố
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={meta.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      Trước
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={meta.page >= meta.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Sau
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {canCreate && (
        <IncidentFormDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          mode="create"
          incidentTypes={typesQuery.data ?? []}
          onCreate={async (input) => {
            const created = await mutations.createIncident.mutateAsync(input);
            toast.success(`Đã tạo sự cố ${created.code}`);
            router.push(`/incidents/${created.id}`);
          }}
          onUpdate={async () => undefined}
        />
      )}
    </AppShell>
  );
}
