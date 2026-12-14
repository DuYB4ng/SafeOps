'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ReasonDialog } from '@/components/common/ReasonDialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useActiveIncidentTypes, useIncidents } from '@/features/incidents/hooks/useIncidents';
import {
  INCIDENT_PRIORITIES,
  INCIDENT_PRIORITY_LABELS,
  INCIDENT_STATUS_LABELS,
} from '@/features/incidents/schemas';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import { apiClient } from '@/services/auth.service';
import type { IncidentPriority } from '@/types/enums';

export type AlertAction = 'CONFIRM' | 'DISMISS' | 'MERGE';

export const alertActionLabels: Record<AlertAction, string> = {
  CONFIRM: 'Xác nhận',
  DISMISS: 'Loại bỏ',
  MERGE: 'Gộp',
};

export type AlertResolution = {
  status: 'CONFIRMED' | 'DISMISSED' | 'MERGED';
  incidentId?: string;
  incidentCode?: string;
};

type ConfirmInput = {
  title: string;
  incidentTypeId: string;
  priority: string;
  latitude?: number;
  longitude?: number;
};

type ActionInput = ConfirmInput | { reason: string } | { targetIncidentId: string };

type ActionAlert = {
  id: string;
  description: string;
  priority: IncidentPriority | null;
  incidentType: { id: string } | null;
};

const field = 'h-9 w-full rounded-md border bg-background px-3';
const openStatuses = ['NEW', 'CONFIRMED', 'DISPATCHED', 'IN_PROGRESS'] as const;
const actionErrors: Record<string, string> = {
  INVALID_TRANSITION: 'Cảnh báo đã được xử lý hoặc sự cố đích không còn mở.',
  MISSING_CLASSIFICATION: 'Chọn loại sự cố và mức ưu tiên.',
  REASON_REQUIRED: 'Nhập lý do loại bỏ cảnh báo.',
};

function ConfirmFields({ alert, disabled }: { alert: ActionAlert; disabled: boolean }) {
  const types = useActiveIncidentTypes();
  return (
    <>
      <label className="grid gap-1">
        Tiêu đề sự cố
        <Input name="title" maxLength={255} required />
      </label>
      <label className="grid gap-1">
        Loại sự cố
        <select
          key={String(types.isSuccess)}
          name="incidentTypeId"
          className={field}
          defaultValue={alert.incidentType?.id ?? ''}
          disabled={!types.isSuccess || disabled}
          required
        >
          <option value="">{types.isPending ? 'Đang tải…' : 'Chọn loại sự cố'}</option>
          {types.data?.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </select>
      </label>
      {types.isError && (
        <p role="alert">
          Không tải được loại sự cố.{' '}
          <Button type="button" variant="link" onClick={() => void types.refetch()}>
            Thử lại
          </Button>
        </p>
      )}
      <label className="grid gap-1">
        Mức ưu tiên
        <select name="priority" className={field} defaultValue={alert.priority ?? ''} required>
          <option value="">Chọn mức ưu tiên</option>
          {INCIDENT_PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {INCIDENT_PRIORITY_LABELS[priority]}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-1 text-muted-foreground">
          Để trống cả hai để dùng tọa độ của cảnh báo.
        </legend>
        <label className="grid gap-1">
          Vĩ độ
          <Input name="latitude" type="number" min={-90} max={90} step="0.0000001" />
        </label>
        <label className="grid gap-1">
          Kinh độ
          <Input name="longitude" type="number" min={-180} max={180} step="0.0000001" />
        </label>
      </fieldset>
    </>
  );
}

function MergeFields() {
  const [status, setStatus] = useState<(typeof openStatuses)[number]>('CONFIRMED');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const incidents = useIncidents({ status, search, page });
  const items = incidents.data?.data ?? [];
  return (
    <>
      <label className="grid gap-1">
        Trạng thái sự cố đích
        <select
          value={status}
          className={field}
          onChange={(event) => {
            setStatus(event.target.value as typeof status);
            setPage(1);
          }}
        >
          {openStatuses.map((item) => (
            <option key={item} value={item}>
              {INCIDENT_STATUS_LABELS[item]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        Tìm theo mã hoặc tiêu đề
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </label>
      <label className="grid gap-1">
        Sự cố đích
        <select
          key={JSON.stringify([status, search, page])}
          name="targetIncidentId"
          className={field}
          defaultValue=""
          disabled={!incidents.isSuccess || !items.length}
          required
        >
          <option value="">{incidents.isPending ? 'Đang tải…' : 'Chọn sự cố đích'}</option>
          {items.map(({ id, code, title }) => (
            <option key={id} value={id}>
              {code} · {title}
            </option>
          ))}
        </select>
      </label>
      {incidents.isSuccess && !items.length && <p role="status">Không có sự cố đang mở phù hợp.</p>}
      {incidents.isError && (
        <p role="alert">
          Không tải được sự cố.{' '}
          <Button type="button" variant="link" onClick={() => void incidents.refetch()}>
            Thử lại
          </Button>
        </p>
      )}
      {incidents.isSuccess && (page > 1 || incidents.data.meta.totalPages > 1) && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Trang trước
          </Button>
          <span>Trang {page}</span>
          <Button
            type="button"
            variant="outline"
            disabled={page >= incidents.data.meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </Button>
        </div>
      )}
    </>
  );
}

export function AlertActionDialog({
  action,
  alert,
  close,
  onResolved,
}: {
  action: AlertAction;
  alert: ActionAlert;
  close: () => void;
  onResolved: (result: AlertResolution) => void;
}) {
  const client = useQueryClient();
  const [error, setError] = useState('');
  const execute = useMutation({
    mutationFn: async (body: ActionInput) => {
      try {
        return await apiClient.request<AlertResolution>(
          `/alerts/${alert.id}/${action.toLowerCase()}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            notify: false,
          },
        );
      } catch (cause) {
        if (cause instanceof ApiError) {
          if (cause.code === 'INVALID_TRANSITION') {
            void client.invalidateQueries({ queryKey: queryKeys.alerts.all });
            void client.invalidateQueries({ queryKey: queryKeys.incidents.all });
          }
          throw new Error(actionErrors[cause.code] ?? cause.message);
        }
        throw cause;
      }
    },
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey: queryKeys.alerts.all });
      void client.invalidateQueries({ queryKey: queryKeys.incidents.all });
      void client.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void client.invalidateQueries({ queryKey: queryKeys.map.all });
      onResolved(result);
    },
  });

  if (action === 'DISMISS') {
    return (
      <ReasonDialog
        open
        onOpenChange={(open) => {
          if (!open && !execute.isPending) close();
        }}
        title="Loại bỏ cảnh báo"
        description={alert.description}
        minLength={1}
        confirmLabel="Loại bỏ"
        onConfirm={async (reason) => {
          await execute.mutateAsync({ reason });
        }}
      />
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (execute.isPending) return;
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? '').trim();
    setError('');
    if (action === 'MERGE') {
      const targetIncidentId = read('targetIncidentId');
      if (!targetIncidentId) return setError('Chọn sự cố đích.');
      execute.mutate({ targetIncidentId });
      return;
    }

    const title = read('title');
    const incidentTypeId = read('incidentTypeId');
    const priority = read('priority');
    const latitude = read('latitude');
    const longitude = read('longitude');
    if (!title || !incidentTypeId || !priority) {
      return setError('Nhập tiêu đề, chọn loại sự cố và mức ưu tiên.');
    }
    if (Boolean(latitude) !== Boolean(longitude)) return setError('Nhập đủ vĩ độ và kinh độ.');
    execute.mutate({
      title,
      incidentTypeId,
      priority,
      ...(latitude ? { latitude: Number(latitude), longitude: Number(longitude) } : {}),
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !execute.isPending) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{action === 'CONFIRM' ? 'Xác nhận cảnh báo' : 'Gộp vào sự cố'}</DialogTitle>
          <DialogDescription className="break-words">{alert.description}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={submit}
          onChange={() => {
            setError('');
            execute.reset();
          }}
        >
          <fieldset className="grid gap-3" disabled={execute.isPending}>
            {action === 'CONFIRM' ? (
              <ConfirmFields alert={alert} disabled={execute.isPending} />
            ) : (
              <MergeFields />
            )}
          </fieldset>
          {(error || execute.error) && (
            <p role="alert" className="text-destructive">
              {error || execute.error?.message}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={execute.isPending} onClick={close}>
              Hủy
            </Button>
            <Button type="submit" disabled={execute.isPending}>
              {alertActionLabels[action]}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
