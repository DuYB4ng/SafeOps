'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { Camera, Expand } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { apiClient } from '@/services/auth.service';

export type AlertPhoto = { id: string; originalName: string; mimeType: string; fileSize: number };
export type AlertImagePreview = { src: string; name: string };

export function AlertEvidenceGallery({
  alertId,
  photos,
  onPreview,
}: {
  alertId: string;
  photos: AlertPhoto[];
  onPreview: (image: AlertImagePreview) => void;
}) {
  return (
    <section className="space-y-3" aria-label="Ảnh Reporter đã gửi">
      <h3 className="flex items-center gap-2 font-semibold">
        <Camera size={18} className="text-primary" />
        Ảnh minh chứng{' '}
        <span className="text-xs font-normal text-muted-foreground">({photos.length})</span>
      </h3>
      {photos.length ? (
        <div className={photos.length === 1 ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-2'}>
          {photos.map((photo) => (
            <EvidenceImage key={photo.id} alertId={alertId} photo={photo} onPreview={onPreview} />
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border bg-muted/30 p-5 text-center text-sm text-muted-foreground">
          Báo cáo không có ảnh đính kèm.
        </p>
      )}
    </section>
  );
}

function EvidenceImage({
  alertId,
  photo,
  onPreview,
}: {
  alertId: string;
  photo: AlertPhoto;
  onPreview: (image: AlertImagePreview) => void;
}) {
  const { user } = useAuth();
  const [src, setSrc] = useState<string>();
  const image = useQuery({
    queryKey: [...queryKeys.alerts.detail(alertId), 'image', photo.id, user?.id],
    queryFn: ({ signal }) =>
      apiClient.requestBlob(`/uploads/${encodeURIComponent(photo.id)}`, { signal, notify: false }),
    enabled: Boolean(user),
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
    <figure className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
      {image.isError ? (
        <div className="grid min-h-40 content-center gap-2 p-3 text-sm" role="alert">
          <p>Không tải được ảnh minh chứng.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void image.refetch()}>
            Thử lại ảnh
          </Button>
        </div>
      ) : src ? (
        <button
          type="button"
          className="group relative block w-full bg-muted"
          aria-label={`Phóng to ảnh ${photo.originalName}`}
          onClick={() => onPreview({ src, name: photo.originalName })}
        >
          <Image
            src={src}
            alt={photo.originalName}
            width={480}
            height={320}
            unoptimized
            className="h-52 w-full object-contain"
          />
          <span className="absolute bottom-2 right-2 rounded-md bg-card/90 p-1.5 text-foreground shadow-sm">
            <Expand size={16} />
          </span>
        </button>
      ) : (
        <p
          role="status"
          className="flex min-h-40 items-center justify-center bg-muted/30 text-sm text-muted-foreground"
        >
          Đang tải ảnh…
        </p>
      )}
      <figcaption
        className="truncate px-3 py-2 text-xs text-muted-foreground"
        title={photo.originalName}
      >
        {photo.originalName}
      </figcaption>
    </figure>
  );
}
