'use client';

import '../alert-actions.css';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { ReasonDialog } from '@/components/common/ReasonDialog';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import type { GeoPoint } from '@/types/geo';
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
import { useActiveIncidentTypes, useIncidents } from '@/hooks/useIncidentsRead';
import {
  INCIDENT_PRIORITIES,
  INCIDENT_PRIORITY_LABELS,
  INCIDENT_STATUS_LABELS,
} from '@/lib/incident-labels';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTimeVN } from '@/lib/datetime';
import { ApiError } from '@/services/api-client';
import { apiClient } from '@/services/auth.service';
import { useAuth } from '@/hooks/useAuth';
import { ShieldCheck, FileText, MapPin } from 'lucide-react';
import {
  AlertEvidenceGallery,
  type AlertPhoto,
  type AlertImagePreview,
} from './AlertEvidenceGallery';
import type { AlertSource, IncidentPriority } from '@/types/enums';

export type AlertAction = 'CONFIRM' | 'DISMISS' | 'MERGE';

export const alertActionLabels: Record<AlertAction, string> = {
  CONFIRM: 'Xác nhận',
  DISMISS: 'Loại bỏ',
  MERGE: 'Gộp',
};

export const alertActionButtonStyles: Record<AlertAction, string> = {
  CONFIRM: 'safeops-alert-action safeops-alert-confirm',
  MERGE: 'safeops-alert-action safeops-alert-merge',
  DISMISS:
    'min-h-10 border-destructive/30 bg-destructive/10 px-3 font-semibold text-destructive hover:bg-destructive/20 hover:text-destructive',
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
  incidentType: { id: string; name?: string } | null;
  source?: AlertSource;
  locationDescription?: string | null;
  receivedAt?: string;
};

function useAlertDetail(id: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...queryKeys.alerts.detail(id), user?.id],
    queryFn: ({ signal }) =>
      apiClient.request<ActionAlert & GeoPoint & { attachments: AlertPhoto[] }>(
        `/alerts/${encodeURIComponent(id)}`,
        { signal, notify: false },
      ),
    enabled: Boolean(user),
    retry: false,
  });
}

function AlertReportReview({
  alert,
  onPreview,
}: {
  alert: ActionAlert;
  onPreview: (image: AlertImagePreview) => void;
}) {
  const detail = useAlertDetail(alert.id);
  const report = detail.data ?? alert;
  const sources = { REPORTER: 'Người báo cáo', OPERATOR: 'Nhập tay', AUTOMATED: 'Tự động' };
  return (
    <section
      aria-label="Thông tin báo cáo"
      className="grid content-start gap-5 rounded-xl border border-border bg-card p-5 text-sm"
    >
      <h3 className="flex items-center gap-2 font-semibold">
        <FileText size={18} className="text-primary" />
        Thông tin báo cáo
      </h3>
      <dl className="grid gap-3">
        <div>
          <dt className="text-muted-foreground">Nội dung phản ánh</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words leading-6">{report.description}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Vị trí báo cáo</dt>
          <dd className="mt-1 break-words">
            {report.locationDescription || 'Chưa có mô tả vị trí'}
          </dd>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-muted-foreground">Nguồn báo cáo</dt>
            <dd>{alert.source ? sources[alert.source] : 'Chưa có thông tin'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Tiếp nhận lúc</dt>
            <dd>{formatDateTimeVN(alert.receivedAt)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Loại sự cố đã báo</dt>
            <dd>{alert.incidentType?.name || 'Chưa phân loại'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Mức ưu tiên đã báo</dt>
            <dd>{alert.priority ? INCIDENT_PRIORITY_LABELS[alert.priority] : 'Chưa phân mức'}</dd>
          </div>
        </div>
      </dl>
      <div className="border-t border-border pt-4">
        {detail.isPending ? (
          <p role="status">Đang tải chi tiết và ảnh báo cáo…</p>
        ) : detail.isError ? (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>Chưa tải được chi tiết và ảnh báo cáo.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void detail.refetch()}>
              Thử lại chi tiết
            </Button>
          </div>
        ) : (
          <AlertEvidenceGallery
            alertId={alert.id}
            photos={detail.data.attachments}
            onPreview={onPreview}
          />
        )}
      </div>
    </section>
  );
}

const field = 'h-9 w-full rounded-md border bg-background px-3';
const openStatuses = ['NEW', 'CONFIRMED', 'DISPATCHED', 'IN_PROGRESS'] as const;
const actionErrors: Record<string, string> = {
  INVALID_TRANSITION: 'Cảnh báo đã được xử lý hoặc sự cố đích không còn mở.',
  MISSING_CLASSIFICATION: 'Chọn loại sự cố và mức ưu tiên.',
  REASON_REQUIRED: 'Nhập lý do loại bỏ cảnh báo.',
};

function AlertLocationPicker({
  alertId,
  value,
  onChange,
  disabled,
}: {
  alertId: string;
  value: GeoPoint | null;
  onChange: (point: GeoPoint | null) => void;
  disabled: boolean;
}) {
  const detail = useAlertDetail(alertId);
  const original =
    detail.data &&
    Number.isFinite(detail.data.latitude) &&
    Number.isFinite(detail.data.longitude) &&
    Math.abs(detail.data.latitude) <= 90 &&
    Math.abs(detail.data.longitude) <= 180
      ? { latitude: detail.data.latitude, longitude: detail.data.longitude }
      : null;
  return (
    <section
      aria-label="Vị trí xác nhận sự cố"
      className="mt-1 grid min-w-0 gap-3 border-t border-primary/15 pt-4"
    >
      <h3 className="flex items-center gap-2 font-semibold">
        <MapPin size={18} className="text-primary" />
        Vị trí xác nhận sự cố
      </h3>
      <p className="text-xs leading-5 text-muted-foreground">
        Bấm bản đồ hoặc kéo ghim để chọn đúng nơi xảy ra sự cố.
      </p>
      {detail.isPending ? (
        <p role="status">Đang tải vị trí báo cáo…</p>
      ) : detail.isError ? (
        <div role="alert" className="space-y-2 text-sm">
          <p>Chưa tải được vị trí báo cáo.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void detail.refetch()}>
            Thử lại vị trí
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl" style={{ height: 260 }}>
          <LocationPickerMap
            value={value ?? original}
            height={260}
            zoom={17}
            readOnly={disabled}
            onChange={(point) => {
              if (!disabled) onChange(point);
            }}
          />
        </div>
      )}
      {detail.isSuccess && (
        <p role="status" className="text-xs leading-5 text-muted-foreground">
          {value
            ? 'Đã điều chỉnh ghim. Vị trí này sẽ được dùng khi xác nhận sự cố.'
            : original
              ? 'Đang dùng vị trí gốc của báo cáo.'
              : 'Báo cáo chưa có tọa độ hợp lệ. Bạn có thể chọn vị trí trên bản đồ.'}
        </p>
      )}
      {value && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          Dùng lại vị trí báo cáo
        </Button>
      )}
    </section>
  );
}

function ConfirmFields({
  alert,
  disabled,
  location,
  onLocationChange,
}: {
  alert: ActionAlert;
  disabled: boolean;
  location: GeoPoint | null;
  onLocationChange: (point: GeoPoint | null) => void;
}) {
  const types = useActiveIncidentTypes();
  return (
    <>
      <label className="grid gap-1">
        Tiêu đề sự cố
        <Input
          name="title"
          defaultValue={alert.description.split('\n')[0].slice(0, 255)}
          maxLength={255}
          required
        />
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
      <AlertLocationPicker
        alertId={alert.id}
        value={location}
        onChange={onLocationChange}
        disabled={disabled}
      />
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
  const [preview, setPreview] = useState<AlertImagePreview | null>(null);
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const previewTrigger = useRef<HTMLElement | null>(null);
  const previewBack = useRef<HTMLButtonElement | null>(null);
  function closePreview() {
    setPreview(null);
    requestAnimationFrame(() => previewTrigger.current?.focus());
  }
  function showPreview(image: AlertImagePreview) {
    previewTrigger.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPreview(image);
    requestAnimationFrame(() => previewBack.current?.focus());
  }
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
    if (!title || !incidentTypeId || !priority) {
      return setError('Nhập tiêu đề, chọn loại sự cố và mức ưu tiên.');
    }
    execute.mutate({
      title,
      incidentTypeId,
      priority,
      ...(location ?? {}),
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !execute.isPending) {
          if (preview) closePreview();
          else close();
        }
      }}
    >
      <DialogContent
        onEscapeKeyDown={(event) => {
          if (preview) {
            event.preventDefault();
            closePreview();
          }
        }}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
        style={
          action === 'CONFIRM'
            ? { width: 'min(1120px, calc(100vw - 2rem))', maxWidth: 'calc(100vw - 2rem)' }
            : undefined
        }
      >
        <DialogHeader
          className={
            action === 'CONFIRM' ? 'rounded-xl border border-primary/15 bg-primary/5 p-5 pr-10' : ''
          }
        >
          <DialogTitle className="break-words">
            {preview ? preview.name : action === 'CONFIRM' ? 'Xác nhận cảnh báo' : 'Gộp vào sự cố'}
          </DialogTitle>
          <DialogDescription className="break-words">
            {preview
              ? 'Ảnh minh chứng đính kèm báo cáo.'
              : action === 'CONFIRM'
                ? 'Kiểm tra thông tin báo cáo, bổ sung phân loại rồi xác nhận tạo sự cố.'
                : alert.description}
          </DialogDescription>
        </DialogHeader>
        {preview && (
          <div className="grid gap-4">
            <Button
              ref={previewBack}
              type="button"
              variant="outline"
              className="safeops-back-control justify-self-start"
              onClick={closePreview}
            >
              ← Quay lại báo cáo
            </Button>
            <Image
              src={preview.src}
              alt={`Ảnh phóng to: ${preview.name}`}
              width={1200}
              height={900}
              unoptimized
              className="max-h-[65dvh] w-full rounded-lg bg-muted object-contain"
            />
          </div>
        )}
        <div
          style={preview ? { display: 'none' } : undefined}
          className={
            action === 'CONFIRM'
              ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]'
              : ''
          }
        >
          {action === 'CONFIRM' && <AlertReportReview alert={alert} onPreview={showPreview} />}
          <form
            className={
              action === 'CONFIRM'
                ? 'grid gap-4 rounded-xl border border-primary/15 bg-primary/5 p-5'
                : 'grid gap-3'
            }
            onSubmit={submit}
            onChange={() => {
              setError('');
              execute.reset();
            }}
          >
            {action === 'CONFIRM' && (
              <h3 className="flex items-center gap-2 font-semibold">
                <ShieldCheck size={18} className="text-primary" />
                Phân loại và tạo sự cố
              </h3>
            )}
            <fieldset className="grid gap-3" disabled={execute.isPending}>
              {action === 'CONFIRM' ? (
                <ConfirmFields
                  alert={alert}
                  disabled={execute.isPending}
                  location={location}
                  onLocationChange={(point) => {
                    if (execute.isPending) return;
                    setLocation(point);
                    setError('');
                    execute.reset();
                  }}
                />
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
              <Button
                type="submit"
                className={alertActionButtonStyles[action]}
                disabled={execute.isPending}
              >
                {alertActionLabels[action]}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
