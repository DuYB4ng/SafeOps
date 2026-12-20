'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { Camera, Expand } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { formatDateTimeVN } from '@/lib/datetime';
import { apiClient } from '@/services/auth.service';
import { dispatchesApi } from '@/services/dispatches.service';
import type { IncidentAttachmentItem, IncidentDispatchSummary } from '@/types/incidents';

type Preview = { src: string; name: string };

export function ResponderEvidence({
  incidentId,
  dispatches,
}: {
  incidentId: string;
  dispatches: readonly IncidentDispatchSummary[];
}) {
  const { user } = useAuth();
  const [preview, setPreview] = useState<Preview | null>(null);
  const completed = dispatches.filter((dispatch) => dispatch.status === 'DONE');
  return (
    <section
      className="space-y-4 rounded-xl border border-border bg-card p-5"
      aria-label="Ảnh hoàn thành nhiệm vụ từ Responder"
    >
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Camera className="size-4 text-primary" aria-hidden="true" />
        Ảnh hoàn thành nhiệm vụ từ Responder
      </h2>
      {completed.length ? (
        completed.map((dispatch) => (
          <CompletedDispatchEvidence
            key={`${user?.id}:${dispatch.id}`}
            incidentId={incidentId}
            dispatch={dispatch}
            onPreview={setPreview}
          />
        ))
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có lệnh điều phối đã hoàn thành.</p>
      )}
      <Dialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl"
          closeButtonLabel="Đóng ảnh Responder"
        >
          <DialogHeader>
            <DialogTitle className="break-words pr-6">
              {preview?.name ?? 'Ảnh hoàn thành nhiệm vụ'}
            </DialogTitle>
            <DialogDescription>
              Ảnh minh chứng do lực lượng hiện trường gửi khi hoàn thành nhiệm vụ.
            </DialogDescription>
          </DialogHeader>
          {preview && (
            <Image
              src={preview.src}
              alt={preview.name}
              width={1200}
              height={800}
              unoptimized
              className="max-h-[70dvh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function CompletedDispatchEvidence({
  incidentId,
  dispatch,
  onPreview,
}: {
  incidentId: string;
  dispatch: IncidentDispatchSummary;
  onPreview: (preview: Preview) => void;
}) {
  const { user } = useAuth();
  const evidence = useQuery({
    queryKey: [
      ...queryKeys.incidents.detail(incidentId),
      'responder-evidence',
      dispatch.id,
      user?.id,
    ],
    queryFn: async ({ signal }) => {
      const data = await dispatchesApi.detail(dispatch.id, signal);
      if (
        data.id !== dispatch.id ||
        data.incidentId !== incidentId ||
        !Array.isArray(data.attachments)
      )
        throw new Error('Chưa nhận được dữ liệu ảnh của lệnh điều phối.');
      return data;
    },
    enabled: user?.role === 'OPERATOR' || user?.role === 'COMMANDER',
    retry: false,
  });
  return (
    <div className="min-w-0 space-y-3 rounded-lg border border-border p-4">
      <h3 className="break-words text-sm font-semibold">
        {dispatch.unit?.name ?? 'Đơn vị lực lượng'}
      </h3>
      {evidence.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải minh chứng hoàn thành…
        </p>
      ) : evidence.isError ? (
        <div role="alert" className="space-y-2 text-sm">
          <p>Không tải được minh chứng của lực lượng này.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void evidence.refetch()}>
            Thử lại minh chứng
          </Button>
        </div>
      ) : (
        <>
          {evidence.data.doneAt && (
            <p className="text-xs text-muted-foreground">
              Hoàn thành lúc {formatDateTimeVN(evidence.data.doneAt)}
            </p>
          )}
          {evidence.data.resultNote && (
            <p className="whitespace-pre-wrap break-words text-sm">{evidence.data.resultNote}</p>
          )}
          {evidence.data.attachments?.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {evidence.data.attachments.map((file) => (
                <ResponderPhoto
                  key={file.id}
                  incidentId={incidentId}
                  dispatchId={dispatch.id}
                  file={file}
                  onPreview={onPreview}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Lực lượng không gửi ảnh khi hoàn thành nhiệm vụ.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function ResponderPhoto({
  incidentId,
  dispatchId,
  file,
  onPreview,
}: {
  incidentId: string;
  dispatchId: string;
  file: IncidentAttachmentItem;
  onPreview: (preview: Preview) => void;
}) {
  const { user } = useAuth();
  const [src, setSrc] = useState<string>();
  const image = useQuery({
    queryKey: [
      ...queryKeys.incidents.detail(incidentId),
      'responder-photo',
      dispatchId,
      file.filePath,
      user?.id,
    ],
    queryFn: ({ signal }) => {
      // Dispatch attachment IDs differ from upload IDs. Only use the private API path supplied by the server.
      const match = /^\/api\/v1\/uploads\/([^/?#]+)$/.exec(file.filePath);
      if (!match) throw new Error('Đường dẫn ảnh minh chứng không hợp lệ.');
      return apiClient.requestBlob(`/uploads/${encodeURIComponent(match[1])}`, {
        signal,
        notify: false,
      });
    },
    enabled: user?.role === 'OPERATOR' || user?.role === 'COMMANDER',
    retry: false,
  });
  useEffect(() => {
    if (!image.data) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setSrc(reader.result);
    };
    reader.readAsDataURL(image.data);
    return () => {
      reader.onload = null;
      if (reader.readyState === FileReader.LOADING) reader.abort();
    };
  }, [image.data]);
  return (
    <figure className="min-w-0 overflow-hidden rounded-lg border border-border">
      {image.isError ? (
        <div role="alert" className="space-y-2 p-3 text-sm">
          <p>Không tải được ảnh minh chứng.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void image.refetch()}>
            Thử lại ảnh
          </Button>
        </div>
      ) : src ? (
        <button
          type="button"
          className="relative block w-full bg-muted"
          aria-label={`Phóng to ảnh Responder ${file.originalName}`}
          onClick={() => onPreview({ src, name: file.originalName })}
        >
          <Image
            src={src}
            alt={file.originalName}
            width={480}
            height={320}
            unoptimized
            className="h-52 w-full object-contain"
          />
          <span className="absolute bottom-2 right-2 rounded-md bg-card/90 p-1.5">
            <Expand size={16} />
          </span>
        </button>
      ) : (
        <p
          role="status"
          className="grid h-52 place-items-center bg-muted text-sm text-muted-foreground"
        >
          Đang tải ảnh…
        </p>
      )}
      <figcaption className="truncate p-3 text-xs text-muted-foreground" title={file.originalName}>
        {file.originalName}
      </figcaption>
    </figure>
  );
}
