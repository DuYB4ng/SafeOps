'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock3,
  Eye,
  FileImage,
  Flag,
  MapPin,
  Pencil,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Truck,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DispatchStatusBadge } from '@/components/common/DispatchStatusBadge';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { MarqueeBadge } from '@/components/common/MarqueeBadge';
import { ReasonDialog } from '@/components/common/ReasonDialog';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { UnitSuggestionsDialog } from '@/components/common/UnitSuggestionsDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN } from '@/lib/datetime';
import { canMutateIncidents, canViewReporterPhone } from '@/lib/permissions';
import { UNIT_TYPE_LABELS } from '@/lib/unit-labels';
import { authService } from '@/services/auth.service';
import type { DispatchStatus } from '@/types/enums';
import type { IncidentAttachmentItem, IncidentDispatchSummary } from '@/types/incidents';
import {
  useActiveIncidentTypes,
  useIncident,
  useIncidentLogs,
  useIncidentMutations,
} from '../hooks/useIncidents';
import { ChangePriorityDialog } from './ChangePriorityDialog';
import { CloseIncidentDialog } from './CloseIncidentDialog';
import { IncidentFormDialog } from './IncidentFormDialog';
import { IncidentTimeline } from './IncidentTimeline';
import { ResponderEvidence } from './ResponderEvidence';

const ACTIVE_DISPATCH_STATUSES: readonly DispatchStatus[] = [
  'ASSIGNED',
  'ACCEPTED',
  'EN_ROUTE',
  'ON_SCENE',
];

function resolveUploadEndpoint(filePath: string): string {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL ?? '/api/v1').replace(/\/$/, '');
  if (filePath.startsWith('http://') || filePath.startsWith('https://')) return filePath;
  if (filePath.startsWith('/api/v1/')) {
    return `${apiBase}${filePath.slice('/api/v1'.length)}`;
  }
  return `${apiBase}${filePath.startsWith('/') ? filePath : `/${filePath}`}`;
}

export function IncidentDetailScreen({ id }: { id: string }) {
  const { user } = useAuth();
  const role = user?.role ?? 'OPERATOR';
  const showTimeline = role !== 'REPORTER';

  const detailQuery = useIncident(id);
  const logsQuery = useIncidentLogs(id, showTimeline && Boolean(detailQuery.data));
  const typesQuery = useActiveIncidentTypes(role === 'OPERATOR' || role === 'COMMANDER');
  const mutations = useIncidentMutations(id);

  const [unitDialog, setUnitDialog] = useState<'suggestions' | 'dispatch' | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [cancelDispatchTarget, setCancelDispatchTarget] = useState<IncidentDispatchSummary | null>(
    null,
  );
  const canCancelDispatch = canMutateIncidents(role);

  const [previewItem, setPreviewItem] = useState<IncidentAttachmentItem | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const previewAbortRef = useRef<AbortController | null>(null);

  function closePreview() {
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    setPreviewItem(null);
    setPreviewLoading(false);
    setPreviewError('');
    setPreviewBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }

  function openPreview(file: IncidentAttachmentItem) {
    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;

    setPreviewBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPreviewItem(file);
    setPreviewLoading(true);
    setPreviewError('');

    const token = authService.session.getSnapshot().accessToken;
    void fetch(resolveUploadEndpoint(file.filePath), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Không thể tải ảnh minh chứng (${res.status}).`);
        return res.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        setPreviewBlobUrl(URL.createObjectURL(blob));
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setPreviewError(err instanceof Error ? err.message : 'Không thể mở tệp đính kèm.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
  }

  const incident = detailQuery.data;
  const actions = incident?.allowedActions ?? [];
  const dispatches = incident?.dispatches ?? [];
  const attachments = incident?.attachments ?? [];
  const showReporterPhone = Boolean(incident?.reporter?.phone) && canViewReporterPhone(role);

  return (
    <AppShell title={incident ? `Sự cố ${incident.code}` : 'Chi tiết sự cố'}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button asChild variant="outline" className="safeops-back-control">
            <Link href="/incidents">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Danh sách sự cố
            </Link>
          </Button>
          {role === 'ADMIN' && (
            <Badge variant="secondary" className="w-auto px-2.5">
              Chế độ xem chỉ đọc (ADMIN)
            </Badge>
          )}
        </div>

        {detailQuery.isPending ? (
          <div
            className="rounded-xl border border-border bg-card p-12 text-center text-sm text-muted-foreground"
            role="status"
          >
            Đang tải hồ sơ sự cố...
          </div>
        ) : detailQuery.isError || !incident ? (
          <div
            className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-12 text-center"
            role="alert"
          >
            <p className="text-sm font-medium text-destructive">
              {detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Không tìm thấy hoặc không có quyền truy cập hồ sơ sự cố.'}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void detailQuery.refetch()}
            >
              Thử lại
            </Button>
          </div>
        ) : (
          <>
            <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-primary">
                      {incident.code}
                    </span>
                    <SeverityBadge priority={incident.priority} />
                    <IncidentStatusBadge status={incident.status} />
                    {incident.incidentType && (
                      <MarqueeBadge
                        variant="outline"
                        label={incident.incidentType.name}
                        className="max-w-[260px]"
                      />
                    )}
                    {incident.dispatchSlaBreachedAt && (
                      <Badge variant="critical" className="w-auto px-2.5">
                        <AlertTriangle className="mr-1 size-3" aria-hidden="true" />
                        Quá hạn SLA điều phối
                      </Badge>
                    )}
                    <span className="text-xs text-muted-foreground">v{incident.version}</span>
                  </div>
                  <h1 className="text-2xl font-semibold text-foreground">{incident.title}</h1>
                </div>

                {actions.length > 0 && (
                  <div
                    className="flex flex-wrap items-center gap-2"
                    aria-label="Hành động nghiệp vụ"
                  >
                    {actions.includes('CONFIRM') && (
                      <Button type="button" onClick={() => setConfirmOpen(true)}>
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        Xác nhận sự cố
                      </Button>
                    )}
                    {actions.includes('DISPATCH') && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setUnitDialog('suggestions')}
                      >
                        <Send className="size-4" aria-hidden="true" />
                        Gợi ý lực lượng
                      </Button>
                    )}
                    {actions.includes('DISPATCH') && (
                      <Button type="button" onClick={() => setUnitDialog('dispatch')}>
                        <Truck className="size-4" aria-hidden="true" />
                        Điều phối lực lượng
                      </Button>
                    )}
                    {actions.includes('CLOSE') && (
                      <Button type="button" onClick={() => setCloseOpen(true)}>
                        <ShieldCheck className="size-4" aria-hidden="true" />
                        Đóng sự cố
                      </Button>
                    )}
                    {actions.includes('REOPEN') && (
                      <Button type="button" variant="secondary" onClick={() => setReopenOpen(true)}>
                        <RotateCcw className="size-4" aria-hidden="true" />
                        Mở lại sự cố
                      </Button>
                    )}
                    {actions.includes('UPDATE') && (
                      <Button type="button" variant="outline" onClick={() => setEditOpen(true)}>
                        <Pencil className="size-4" aria-hidden="true" />
                        Chỉnh sửa
                      </Button>
                    )}
                    {actions.includes('CHANGE_PRIORITY') && (
                      <Button type="button" variant="outline" onClick={() => setPriorityOpen(true)}>
                        <Flag className="size-4" aria-hidden="true" />
                        Đổi ưu tiên
                      </Button>
                    )}
                    {actions.includes('CANCEL') && (
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => setCancelOpen(true)}
                      >
                        <Ban className="size-4" aria-hidden="true" />
                        Hủy sự cố
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {incident.description && (
                <p className="whitespace-pre-line rounded-lg bg-secondary/40 p-3.5 text-sm leading-relaxed text-foreground">
                  {incident.description}
                </p>
              )}

              {incident.resolutionNote && (
                <div className="rounded-lg border border-border bg-accent/40 p-3.5 text-sm">
                  <strong className="font-semibold text-foreground">Kết quả xử lý: </strong>
                  <span className="text-foreground">{incident.resolutionNote}</span>
                </div>
              )}

              {incident.cancelReason && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive">
                  <strong className="font-semibold">Lý do hủy sự cố: </strong>
                  <span>{incident.cancelReason}</span>
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="flex flex-col gap-6 lg:col-span-2">
                <section className="rounded-xl border border-border bg-card p-5">
                  <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                    <Truck className="size-4 text-primary" aria-hidden="true" />
                    Lệnh điều phối lực lượng ({dispatches.length})
                  </h2>
                  {dispatches.length === 0 ? (
                    <p className="py-4 text-sm text-muted-foreground">
                      Chưa có lệnh điều phối nào được gán cho sự cố này.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {dispatches.map((dispatch) => (
                        <div
                          key={dispatch.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 text-sm"
                        >
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">
                              {dispatch.unit?.name ?? 'Đơn vị lực lượng'}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {dispatch.unit ? UNIT_TYPE_LABELS[dispatch.unit.type] : '—'} · Giao
                              lúc {formatDateTimeVN(dispatch.assignedAt)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <DispatchStatusBadge status={dispatch.status} />
                            {canCancelDispatch &&
                              ACTIVE_DISPATCH_STATUSES.includes(dispatch.status) && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() => setCancelDispatchTarget(dispatch)}
                                >
                                  Thu hồi
                                </Button>
                              )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-border bg-card p-5">
                  <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                    <FileImage className="size-4 text-primary" aria-hidden="true" />
                    Tệp ảnh minh chứng ({attachments.length})
                  </h2>
                  {attachments.length === 0 ? (
                    <p className="py-4 text-sm text-muted-foreground">
                      Chưa có ảnh minh chứng đính kèm.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {attachments.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-foreground">
                              {file.originalName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {(file.fileSize / 1024).toFixed(1)} KB · {file.mimeType}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openPreview(file)}
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            Xem
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {(role === 'OPERATOR' || role === 'COMMANDER') && (
                  <ResponderEvidence
                    key={`${user?.id}:${id}`}
                    incidentId={id}
                    dispatches={dispatches}
                  />
                )}
                {showTimeline && (
                  <IncidentTimeline
                    logs={logsQuery.data ?? []}
                    isLoading={logsQuery.isPending}
                    isError={logsQuery.isError}
                    errorMessage={
                      logsQuery.error instanceof Error ? logsQuery.error.message : undefined
                    }
                    onRetry={() => void logsQuery.refetch()}
                  />
                )}
              </div>

              <aside className="flex flex-col gap-6">
                <section className="rounded-xl border border-border bg-card p-5">
                  <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                    <MapPin className="size-4 text-primary" aria-hidden="true" />
                    Vị trí hiện trường
                  </h2>
                  <p className="mb-2 text-sm text-foreground">
                    {incident.locationDescription || 'Chưa có mô tả địa điểm chi tiết'}
                  </p>
                  <p className="mb-3 font-mono text-xs text-muted-foreground">
                    {incident.latitude.toFixed(6)}, {incident.longitude.toFixed(6)}
                  </p>
                  <LocationPickerMap
                    value={{ latitude: incident.latitude, longitude: incident.longitude }}
                    readOnly
                    height={210}
                  />
                </section>

                <section className="rounded-xl border border-border bg-card p-5">
                  <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                    <UserRound className="size-4 text-primary" aria-hidden="true" />
                    Thông tin người báo cáo
                  </h2>
                  {incident.reporter ? (
                    <div className="flex flex-col gap-2 text-sm">
                      <div>
                        <span className="text-xs text-muted-foreground">Họ và tên</span>
                        <p className="font-medium text-foreground">{incident.reporter.fullName}</p>
                      </div>
                      {showReporterPhone && (
                        <div>
                          <span className="text-xs text-muted-foreground">
                            Số điện thoại liên hệ (BR-09)
                          </span>
                          <p className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-foreground">
                            <Phone className="size-3.5 text-primary" aria-hidden="true" />
                            {incident.reporter.phone}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Sự cố được khởi tạo trực tiếp tại trung tâm điều hành SOC.
                    </p>
                  )}
                </section>

                <section className="rounded-xl border border-border bg-card p-5">
                  <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                    <Clock3 className="size-4 text-primary" aria-hidden="true" />
                    Các mốc thời gian
                  </h2>
                  <dl className="flex flex-col gap-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Khởi tạo:</dt>
                      <dd className="font-medium text-foreground">
                        {formatDateTimeVN(incident.createdAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Xác nhận:</dt>
                      <dd className="font-medium text-foreground">
                        {formatDateTimeVN(incident.confirmedAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Điều phối đầu tiên:</dt>
                      <dd className="font-medium text-foreground">
                        {formatDateTimeVN(incident.firstDispatchedAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Có mặt hiện trường:</dt>
                      <dd className="font-medium text-foreground">
                        {formatDateTimeVN(incident.firstOnSceneAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Giải quyết xong:</dt>
                      <dd className="font-medium text-foreground">
                        {formatDateTimeVN(incident.resolvedAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">Đóng hồ sơ:</dt>
                      <dd className="font-medium text-foreground">
                        {formatDateTimeVN(incident.closedAt)}
                      </dd>
                    </div>
                    {incident.cancelledAt && (
                      <div className="flex items-center justify-between gap-2 text-destructive">
                        <dt>Hủy lúc:</dt>
                        <dd className="font-medium">{formatDateTimeVN(incident.cancelledAt)}</dd>
                      </div>
                    )}
                  </dl>
                </section>
              </aside>
            </div>

            <UnitSuggestionsDialog
              key={unitDialog ?? 'closed'}
              mode={unitDialog ?? 'suggestions'}
              incident={{
                id: incident.id,
                code: incident.code,
                location:
                  incident.locationDescription || `${incident.latitude}, ${incident.longitude}`,
                allowedActions: actions,
              }}
              open={unitDialog !== null}
              onOpenChange={(open) => {
                if (!open) setUnitDialog(null);
              }}
            />

            <IncidentFormDialog
              open={editOpen}
              onOpenChange={setEditOpen}
              mode="edit"
              initialIncident={incident}
              incidentTypes={typesQuery.data ?? []}
              onCreate={async () => undefined}
              onUpdate={async (targetId, body) => {
                await mutations.updateIncident.mutateAsync({ id: targetId, body });
                toast.success(`Đã cập nhật hồ sơ sự cố ${incident.code}`);
              }}
            />

            <ChangePriorityDialog
              open={priorityOpen}
              onOpenChange={setPriorityOpen}
              incidentCode={incident.code}
              currentPriority={incident.priority}
              onConfirm={async ({ priority, reason }) => {
                await mutations.changePriority.mutateAsync({
                  id: incident.id,
                  body: { version: incident.version, priority, reason },
                });
                toast.success(`Đã đổi mức ưu tiên sự cố ${incident.code} sang ${priority}`);
              }}
            />

            <ConfirmDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title={`Xác nhận sự cố ${incident.code}?`}
              description="Sự cố sẽ chuyển từ NEW sang CONFIRMED, bắt đầu tính đồng hồ SLA điều phối và mở quyền gợi ý/giao lực lượng."
              confirmLabel="Xác nhận sự cố"
              onConfirm={async () => {
                await mutations.confirmIncident.mutateAsync({
                  id: incident.id,
                  version: incident.version,
                });
                toast.success(`Đã xác nhận sự cố ${incident.code}`);
              }}
            />

            <CloseIncidentDialog
              open={closeOpen}
              onOpenChange={setCloseOpen}
              incidentCode={incident.code}
              onConfirm={async (resolutionNote) => {
                await mutations.closeIncident.mutateAsync({
                  id: incident.id,
                  body: { version: incident.version, resolutionNote },
                });
                toast.success(`Đã đóng sự cố ${incident.code}`);
              }}
            />

            <ReasonDialog
              open={cancelOpen}
              onOpenChange={setCancelOpen}
              title={`Hủy sự cố ${incident.code}`}
              description="Toàn bộ lệnh điều phối đang hoạt động của sự cố này sẽ bị thu hồi và giải phóng đơn vị về trạng thái sẵn sàng."
              label="Lý do hủy sự cố (BR-02) *"
              placeholder="Nhập lý do hủy sự cố (ví dụ: báo cáo trùng lặp, thông tin không xác thực)..."
              confirmLabel="Xác nhận hủy sự cố"
              confirmVariant="destructive"
              onConfirm={async (reason) => {
                await mutations.cancelIncident.mutateAsync({
                  id: incident.id,
                  body: { version: incident.version, reason },
                });
                toast.success(`Đã hủy sự cố ${incident.code}`);
              }}
            />

            <ReasonDialog
              open={reopenOpen}
              onOpenChange={setReopenOpen}
              title={`Mở lại sự cố ${incident.code}`}
              description="Chỉ huy (COMMANDER) mở lại hồ sơ về trạng thái CONFIRMED để tiếp tục điều phối xử lý. Lịch sử SLA và nhật ký cũ vẫn được giữ nguyên."
              label="Lý do mở lại sự cố (TR-IN-09) *"
              placeholder="Nhập căn cứ mở lại hồ sơ sự cố..."
              confirmLabel="Xác nhận mở lại"
              confirmVariant="default"
              onConfirm={async (reason) => {
                await mutations.reopenIncident.mutateAsync({
                  id: incident.id,
                  body: { version: incident.version, reason },
                });
                toast.success(`Đã mở lại sự cố ${incident.code}`);
              }}
            />

            <ReasonDialog
              open={cancelDispatchTarget !== null}
              onOpenChange={(open) => {
                if (!open) setCancelDispatchTarget(null);
              }}
              title={`Thu hồi lệnh điều phối${cancelDispatchTarget?.unit?.name ? ` · ${cancelDispatchTarget.unit.name}` : ''}`}
              description="Đơn vị lực lượng sẽ được giải phóng về trạng thái sẵn sàng và nhận thông báo thu hồi lệnh."
              label="Lý do thu hồi lệnh (BR-02) *"
              placeholder="Nhập lý do thu hồi lệnh (ví dụ: điều chuyển sang sự cố khẩn cấp hơn)..."
              confirmLabel="Xác nhận thu hồi"
              confirmVariant="destructive"
              onConfirm={async (reason) => {
                if (!cancelDispatchTarget) return;
                await mutations.cancelDispatch.mutateAsync({
                  dispatchId: cancelDispatchTarget.id,
                  reason,
                });
                toast.success(
                  `Đã thu hồi lệnh điều phối${cancelDispatchTarget.unit?.name ? ` của ${cancelDispatchTarget.unit.name}` : ''}`,
                );
              }}
            />
          </>
        )}
      </div>

      <Dialog
        open={Boolean(previewItem)}
        onOpenChange={(open) => {
          if (!open) closePreview();
        }}
      >
        <DialogContent className="sm:max-w-[36rem]">
          <DialogHeader>
            <DialogTitle>{previewItem?.originalName ?? 'Ảnh minh chứng'}</DialogTitle>
            <DialogDescription>Tệp đính kèm lưu trữ riêng tư của hồ sơ sự cố.</DialogDescription>
          </DialogHeader>
          <div className="flex min-h-[220px] items-center justify-center rounded-lg border border-border bg-secondary/40 p-3">
            {previewLoading ? (
              <p className="text-sm text-muted-foreground">Đang tải ảnh...</p>
            ) : previewError ? (
              <p className="text-sm text-destructive">{previewError}</p>
            ) : previewBlobUrl ? (
              <Image
                src={previewBlobUrl}
                alt={previewItem?.originalName ?? 'Ảnh minh chứng'}
                unoptimized
                width={640}
                height={420}
                className="max-h-[60vh] w-auto rounded object-contain"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
