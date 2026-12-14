'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { DispatchStatusBadge } from '@/components/common/DispatchStatusBadge';
import { ErrorState } from '@/components/common/ErrorState';
import { EvidenceUploader } from '@/components/common/EvidenceUploader';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { ReasonDialog } from '@/components/common/ReasonDialog';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useImageAttachments } from '@/hooks/useImageAttachments';
import { useAuth } from '@/hooks/useAuth';
import { formatDateTimeVN } from '@/lib/datetime';
import { ApiError } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import type { TaskUpdate } from '@/services/dispatches.service';
import { uploadEvidence } from '@/services/uploads.service';
import type { ResponderAction } from '@/types/dispatches';
import { useTaskDetail, useUpdateTask } from '../hooks/useMyTasks';
import { resultNoteSchema } from '../schemas';

const actionLabels: Record<ResponderAction, string> = {
  ACCEPT: 'CHẤP NHẬN',
  DECLINE: 'TỪ CHỐI',
  EN_ROUTE: 'ĐANG DI CHUYỂN',
  ON_SCENE: 'ĐÃ ĐẾN HIỆN TRƯỜNG',
  DONE: 'HOÀN THÀNH',
};

function CompletionForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (update: TaskUpdate) => Promise<unknown>;
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const uploaded = useRef(new Map<string, string>());
  const evidence = useImageAttachments();
  const pending = submitting || busy;

  return (
    <form
      className="grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending || evidence.error) return;
        const result = resultNoteSchema.safeParse(note);
        if (!result.success) {
          setError(result.error.issues[0].message);
          return;
        }
        setError('');
        setSubmitting(true);
        const revision = authService.session.getRevision();
        const ensureCurrentSession = () => {
          if (authService.session.getRevision() !== revision) {
            throw new Error('Phiên đăng nhập đã thay đổi.');
          }
        };
        try {
          const attachmentIds: string[] = [];
          for (const image of evidence.images) {
            ensureCurrentSession();
            const id = uploaded.current.get(image.id) ?? (await uploadEvidence(image.file));
            uploaded.current.set(image.id, id);
            attachmentIds.push(id);
          }
          ensureCurrentSession();
          await onSubmit({ action: 'DONE', resultNote: result.data, attachmentIds });
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Không thể gửi kết quả xử lý.');
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <Label htmlFor="task-result-note">Kết quả xử lý</Label>
      <Textarea
        id="task-result-note"
        required
        rows={4}
        value={note}
        disabled={pending}
        onChange={(event) => setNote(event.target.value)}
      />
      <fieldset disabled={pending}>
        <legend className="mb-2 text-sm font-medium">Ảnh minh chứng</legend>
        <EvidenceUploader
          images={evidence.images}
          error={evidence.error}
          onFiles={(files) => {
            if (!pending) evidence.addFiles(files);
          }}
          onRemove={(id) => {
            if (!pending) evidence.removeImage(id);
          }}
        />
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button className="min-h-12" disabled={pending || Boolean(evidence.error)} type="submit">
        {pending ? 'Đang gửi kết quả…' : actionLabels.DONE}
      </Button>
    </form>
  );
}

export function TaskDetailScreen({ id }: { id: string }) {
  const { user } = useAuth();
  const detail = useTaskDetail(id, user?.unitId);
  const update = useUpdateTask(id);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const status = detail.error instanceof ApiError ? detail.error.statusCode : 500;
  const task = detail.data?.task;
  const incident = detail.data?.incident;
  const actions = task?.allowedActions ?? [];

  return (
    <AppShell title="Chi tiết nhiệm vụ">
      <div className="mx-auto grid w-full min-w-0 max-w-2xl gap-4">
        <Button asChild variant="outline" className="justify-self-start">
          <Link href="/my-tasks">Về nhiệm vụ của tôi</Link>
        </Button>
        {!user?.unitId && <p role="alert">Tài khoản chưa được gán đơn vị.</p>}
        {user?.unitId && detail.isPending && <p role="status">Đang tải chi tiết nhiệm vụ…</p>}
        {detail.isError && (
          <ErrorState
            code={status === 403 || status === 404 ? status : 500}
            title="Không tải được chi tiết nhiệm vụ"
            homeHref="/my-tasks"
            homeLabel="Nhiệm vụ của tôi"
            onRetry={() => void detail.refetch()}
          />
        )}
        {task && incident && !detail.isError && (
          <>
            <section className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 sm:p-6">
              <p className="text-sm text-muted-foreground">
                {incident.code} · {formatDateTimeVN(task.assignedAt)}
              </p>
              <h1 className="break-words text-2xl font-semibold">{incident.title}</h1>
              <div className="flex flex-wrap gap-2">
                <DispatchStatusBadge status={task.status} />
                {incident.priority && <SeverityBadge priority={incident.priority} />}
              </div>
              {incident.description && (
                <p className="whitespace-pre-wrap break-words">{incident.description}</p>
              )}
              <div>
                <h2 className="font-medium">Chỉ dẫn điều phối</h2>
                <p className="whitespace-pre-wrap break-words">
                  {task.instruction ?? 'Không có chỉ dẫn bổ sung.'}
                </p>
              </div>
              {task.resultNote && (
                <div>
                  <h2 className="font-medium">Kết quả xử lý</h2>
                  <p className="whitespace-pre-wrap break-words">{task.resultNote}</p>
                </div>
              )}
              {task.declineReason && (
                <div>
                  <h2 className="font-medium">Lý do từ chối</h2>
                  <p className="whitespace-pre-wrap break-words">{task.declineReason}</p>
                </div>
              )}
              {task.cancelReason && (
                <div>
                  <h2 className="font-medium">Lý do thu hồi</h2>
                  <p className="whitespace-pre-wrap break-words">{task.cancelReason}</p>
                </div>
              )}
              {(incident.locationDescription ||
                (typeof incident.latitude === 'number' &&
                  typeof incident.longitude === 'number')) && (
                <div className="grid gap-2">
                  <h2 className="font-medium">Vị trí hiện trường</h2>
                  {incident.locationDescription && <p>{incident.locationDescription}</p>}
                  {typeof incident.latitude === 'number' &&
                    typeof incident.longitude === 'number' && (
                      <LocationPickerMap
                        value={{ latitude: incident.latitude, longitude: incident.longitude }}
                        readOnly
                        height={200}
                      />
                    )}
                </div>
              )}
            </section>
            {actions.length > 0 && (
              <section className="grid gap-3 rounded-xl border bg-card p-4 sm:p-6">
                <h2 className="font-medium">Cập nhật nhiệm vụ</h2>
                {(['ACCEPT', 'DECLINE', 'EN_ROUTE', 'ON_SCENE'] as const)
                  .filter((action) => actions.includes(action))
                  .map((action) => (
                    <Button
                      key={action}
                      className="min-h-12"
                      disabled={update.isPending}
                      variant={action === 'DECLINE' ? 'outline' : 'default'}
                      onClick={() => {
                        setActionError('');
                        if (action === 'DECLINE') {
                          setDeclineOpen(true);
                          return;
                        }
                        void update
                          .mutateAsync({ action })
                          .catch((error: Error) => setActionError(error.message));
                      }}
                    >
                      {actionLabels[action]}
                    </Button>
                  ))}
                {actions.includes('DONE') && (
                  <CompletionForm busy={update.isPending} onSubmit={update.mutateAsync} />
                )}
                {actionError && (
                  <p role="alert" className="text-sm text-destructive">
                    {actionError}
                  </p>
                )}
              </section>
            )}
          </>
        )}
        <ReasonDialog
          open={declineOpen}
          onOpenChange={setDeclineOpen}
          title="Từ chối lệnh điều phối"
          description="Nhập lý do để điều phối viên biết vì sao đơn vị không thể nhận lệnh."
          confirmLabel="Từ chối lệnh"
          minLength={1}
          onConfirm={async (reason) => {
            await update.mutateAsync({ action: 'DECLINE', reason });
          }}
        />
      </div>
    </AppShell>
  );
}
