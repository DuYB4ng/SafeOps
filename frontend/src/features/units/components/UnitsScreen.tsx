'use client';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { UNIT_TYPE_LABELS, ALL_UNIT_TYPES, UNIT_STATUS_LABELS } from '@/lib/unit-labels';
import type { UnitsQuery } from '@/types/units';
import { useUnit, useUnits } from '@/hooks/useUnits';
import { UnitEditor } from '@/components/common/UnitEditor';
import { UnitControls } from '@/components/common/UnitControls';

function UnitDetails({ id }: { id: string }) {
  const query = useUnit(id);
  if (query.isPending) return <p role="status">Đang tải nhân sự...</p>;
  if (query.isError) return <p role="alert">{query.error.message}</p>;
  return (
    <div className="mt-3 border-t border-border pt-3">
      <h3 className="font-medium">Nhân sự đơn vị</h3>
      {query.data.members?.length ? (
        <ul>
          {query.data.members.map((member) => (
            <li key={member.id}>
              {member.fullName}
              {!member.isActive && ' (Tài khoản bị khóa)'}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có nhân sự được gán.</p>
      )}
    </div>
  );
}

export function UnitsScreen() {
  const [filters, setFilters] = useState<UnitsQuery>({ page: 1, limit: 20 });
  const [create, setCreate] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const query = useUnits(filters);
  return (
    <AppShell title="Lực lượng">
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Danh bạ lực lượng</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Theo dõi năng lực, vị trí và ca trực của các đội phản ứng.
            </p>
          </div>
          {query.data?.meta.allowedActions?.includes('CREATE') && (
            <Button onClick={() => setCreate(true)}>Thêm lực lượng</Button>
          )}
        </header>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            aria-label="Tìm lực lượng"
            placeholder="Tìm tên hoặc khu vực..."
            value={filters.search ?? ''}
            onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
          />
          <select
            aria-label="Lọc chuyên môn"
            className="min-w-0 rounded-md border border-input bg-background p-2"
            value={filters.type ?? ''}
            onChange={(e) =>
              setFilters({
                ...filters,
                type: (e.target.value || undefined) as UnitsQuery['type'],
                page: 1,
              })
            }
          >
            <option value="">Mọi chuyên môn</option>
            {ALL_UNIT_TYPES.map((type) => (
              <option key={type} value={type}>
                {UNIT_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc trạng thái lực lượng"
            className="min-w-0 rounded-md border border-input bg-background p-2"
            value={filters.status ?? ''}
            onChange={(e) =>
              setFilters({
                ...filters,
                status: (e.target.value || undefined) as UnitsQuery['status'],
                page: 1,
              })
            }
          >
            <option value="">Mọi trạng thái</option>
            {Object.entries(UNIT_STATUS_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {query.isPending && <p role="status">Đang tải lực lượng...</p>}
        {query.isError && (
          <div role="alert" className="rounded-lg border border-destructive p-4">
            <p>{query.error.message}</p>
            <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          </div>
        )}
        {query.data && (
          <>
            {!query.data.data.length && (
              <p className="rounded-xl border border-border p-8 text-center text-muted-foreground">
                Không có lực lượng phù hợp.
              </p>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              {query.data.data.map((unit) => (
                <article
                  key={unit.id}
                  className="min-w-0 rounded-xl border border-border bg-card p-5"
                >
                  <header className="mb-3 flex flex-wrap justify-between gap-2">
                    <h2 className="font-semibold">{unit.name}</h2>
                    <span className="rounded-full border border-border px-2 py-1 text-xs">
                      {UNIT_STATUS_LABELS[unit.status]}
                    </span>
                  </header>
                  <p className="text-sm">
                    {UNIT_TYPE_LABELS[unit.type]} · {unit.area || 'Chưa có khu vực'}
                  </p>
                  <p className="mt-1 break-words text-sm text-muted-foreground">
                    {unit.contactInfo || 'Chưa có liên lạc'}
                  </p>
                  <p className="my-3 text-sm text-muted-foreground">
                    {unit.latitude === null || unit.longitude === null
                      ? 'Chưa cập nhật vị trí'
                      : `${unit.latitude.toFixed(5)}, ${unit.longitude.toFixed(5)}`}
                  </p>
                  <UnitControls unit={unit} />
                  <Button
                    variant="link"
                    className="mt-2 px-0"
                    onClick={() => setExpanded(expanded === unit.id ? null : unit.id)}
                  >
                    Xem nhân sự · {unit.name}
                  </Button>
                  {expanded === unit.id && <UnitDetails id={unit.id} />}
                </article>
              ))}
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {query.data.meta.total} lực lượng · Trang {filters.page} /{' '}
                {Math.max(1, query.data.meta.totalPages)}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={filters.page === 1}
                  onClick={() => setFilters({ ...filters, page: (filters.page ?? 1) - 1 })}
                >
                  Trang trước
                </Button>
                <Button
                  variant="outline"
                  disabled={(filters.page ?? 1) >= query.data.meta.totalPages}
                  onClick={() => setFilters({ ...filters, page: (filters.page ?? 1) + 1 })}
                >
                  Trang sau
                </Button>
              </div>
            </footer>
          </>
        )}
        {create && <UnitEditor mode="create" onClose={() => setCreate(false)} />}
      </main>
    </AppShell>
  );
}
