'use client';

import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Pencil, Plus, Search, Tags } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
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
import { normalizeVietnameseSearch } from '@/lib/search';
import { UNIT_TYPE_LABELS } from '@/lib/unit-labels';
import type { IncidentTypeItem } from '@/types/admin';
import { useIncidentTypeMutations, useIncidentTypes } from '../hooks/useIncidentTypes';
import { IncidentTypeFormDialog } from './IncidentTypeFormDialog';

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export function AdminIncidentTypesScreen() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IncidentTypeItem | null>(null);
  const [deactivatingItem, setDeactivatingItem] = useState<IncidentTypeItem | null>(null);

  const apiFilter = useMemo(() => {
    if (statusFilter === 'ACTIVE') return { isActive: true };
    if (statusFilter === 'INACTIVE') return { isActive: false };
    return { includeInactive: true };
  }, [statusFilter]);

  const typesQuery = useIncidentTypes(apiFilter);
  const mutations = useIncidentTypeMutations();

  const filteredItems = useMemo(() => {
    const items = typesQuery.data ?? [];
    const keyword = normalizeVietnameseSearch(search);
    if (!keyword) return items;
    return items.filter(
      (item) =>
        normalizeVietnameseSearch(item.code).includes(keyword) ||
        normalizeVietnameseSearch(item.name).includes(keyword) ||
        normalizeVietnameseSearch(item.description ?? '').includes(keyword),
    );
  }, [typesQuery.data, search]);

  async function handleReactivate(item: IncidentTypeItem) {
    try {
      const updated = await mutations.updateType.mutateAsync({
        id: item.id,
        body: { isActive: true },
      });
      toast.success(`Đã kích hoạt lại loại sự cố ${updated.name}`);
    } catch {
      /* ApiClient đã hiển thị toast lỗi chuẩn. */
    }
  }

  return (
    <AppShell title="Danh mục loại sự cố">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold text-foreground">
              <Tags className="size-6 text-primary" aria-hidden="true" />
              Danh mục loại sự cố
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Quản trị phân loại sự cố và thứ tự ưu tiên chuyên môn lực lượng gợi ý điều phối
              (BR-15).
            </p>
          </div>
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Thêm loại sự cố
          </Button>
        </div>

        <section
          aria-label="Bộ lọc loại sự cố"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4"
        >
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Tìm kiếm loại sự cố"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm theo mã (FIRE, MEDICAL...) hoặc tên hiển thị..."
              className="pl-9"
            />
          </div>

          <div className="w-full sm:w-52">
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as StatusFilter)}
            >
              <SelectTrigger aria-label="Lọc trạng thái danh mục">
                <SelectValue placeholder="Tất cả danh mục" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả (gồm đã ẩn)</SelectItem>
                <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
                <SelectItem value="INACTIVE">Đã vô hiệu hóa</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-card">
          {typesQuery.isLoading ? (
            <div className="p-10 text-center text-sm text-muted-foreground" role="status">
              Đang tải danh mục loại sự cố...
            </div>
          ) : typesQuery.isError ? (
            <div className="flex flex-col items-center gap-3 p-10 text-center">
              <p className="text-sm font-medium text-destructive">
                {typesQuery.error instanceof Error
                  ? typesQuery.error.message
                  : 'Không thể tải danh mục loại sự cố.'}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void typesQuery.refetch()}
              >
                Thử lại
              </Button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Không có loại sự cố nào khớp với điều kiện tìm kiếm.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Thứ tự</TableHead>
                    <TableHead>Mã &amp; Tên hiển thị</TableHead>
                    <TableHead>Thứ tự lực lượng gợi ý (BR-15)</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        #{item.displayOrder}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{item.name}</span>
                            <code className="rounded bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground">
                              {item.code}
                            </code>
                          </div>
                          {item.description && (
                            <span className="line-clamp-2 max-w-md text-xs text-muted-foreground">
                              {item.description}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {item.suggestedUnitTypes.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.suggestedUnitTypes.map((unitType, idx) => (
                              <Badge key={unitType} variant="secondary">
                                {idx + 1}. {UNIT_TYPE_LABELS[unitType]}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Không chỉ định</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={item.isActive ? 'resolved' : 'canceled'}>
                          {item.isActive ? 'Đang dùng' : 'Vô hiệu hóa'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingItem(item)}
                            aria-label={`Sửa ${item.name}`}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            Sửa
                          </Button>
                          {item.isActive ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setDeactivatingItem(item)}
                              aria-label={`Vô hiệu hóa ${item.name}`}
                            >
                              <Ban className="size-3.5 text-destructive" aria-hidden="true" />
                              Vô hiệu hóa
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={mutations.updateType.isPending}
                              onClick={() => void handleReactivate(item)}
                              aria-label={`Kích hoạt lại ${item.name}`}
                            >
                              <CheckCircle2 className="size-3.5" aria-hidden="true" />
                              Kích hoạt lại
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>

      <IncidentTypeFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        mode="create"
        onCreate={async (input) => {
          const created = await mutations.createType.mutateAsync(input);
          toast.success(`Đã thêm loại sự cố ${created.name}`);
        }}
        onUpdate={async () => undefined}
      />

      <IncidentTypeFormDialog
        open={Boolean(editingItem)}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null);
        }}
        mode="edit"
        initialItem={editingItem}
        onCreate={async () => undefined}
        onUpdate={async (id, input) => {
          const updated = await mutations.updateType.mutateAsync({ id, body: input });
          toast.success(`Đã cập nhật loại sự cố ${updated.name}`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deactivatingItem)}
        onOpenChange={(open) => {
          if (!open) setDeactivatingItem(null);
        }}
        title={`Vô hiệu hóa "${deactivatingItem?.name ?? ''}"?`}
        description="Loại sự cố này sẽ bị ẩn khỏi danh sách chọn khi gửi báo cáo và xác nhận cảnh báo mới, nhưng các hồ sơ sự cố lịch sử vẫn được giữ nguyên."
        confirmLabel="Vô hiệu hóa"
        confirmVariant="destructive"
        onConfirm={async () => {
          if (!deactivatingItem) return;
          await mutations.deactivateType.mutateAsync(deactivatingItem.id);
          toast.success(`Đã vô hiệu hóa loại sự cố ${deactivatingItem.name}`);
        }}
      />
    </AppShell>
  );
}
