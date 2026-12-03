'use client';

import { useRef } from 'react';
import Image from 'next/image';
import { Camera, ImagePlus, UploadCloud, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ImageAttachment } from '@/types/uploads';

type EvidenceUploaderProps = {
  images: readonly ImageAttachment[];
  error: string;
  onFiles: (files: readonly File[]) => void;
  onRemove: (id: string) => void;
};

export function EvidenceUploader({ images, error, onFiles, onRemove }: EvidenceUploaderProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={fileInput}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept="image/jpeg,image/png,image/webp"
        multiple
        aria-label="Chọn ảnh minh chứng"
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        aria-label="Ảnh chụp từ camera"
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{images.length}/5 ảnh đã chọn</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => cameraInput.current?.click()}
        >
          <Camera size={14} />
          Chụp ảnh mới
        </Button>
      </div>
      <div
        className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-secondary/50 px-4 py-6 text-center transition-colors hover:border-primary/60 hover:bg-accent/40"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          onFiles(Array.from(event.dataTransfer.files));
        }}
      >
        <UploadCloud size={28} className="text-muted-foreground" aria-hidden="true" />
        <button
          type="button"
          className="cursor-pointer text-sm text-foreground hover:text-primary"
          onClick={() => fileInput.current?.click()}
        >
          <strong className="font-semibold text-primary">Bấm để chọn ảnh</strong> hoặc kéo thả vào
          đây
        </button>
        <p className="text-xs text-muted-foreground">JPG, PNG, WebP · Tối đa 5 ảnh · 5 MB/ảnh</p>
      </div>
      {error && (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((image) => (
            <figure
              key={image.id}
              className="relative overflow-hidden rounded-lg border border-border bg-card"
            >
              <Image
                src={image.url}
                alt={`Ảnh đã chọn: ${image.file.name}`}
                unoptimized
                width={300}
                height={180}
                className="h-28 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => onRemove(image.id)}
                aria-label={`Xóa ảnh ${image.file.name}`}
                className="absolute top-1.5 right-1.5 flex size-6 cursor-pointer items-center justify-center rounded-full bg-foreground/80 text-background transition-colors hover:bg-destructive"
              >
                <X size={14} />
              </button>
              <figcaption className="flex flex-col gap-0.5 p-2 text-xs">
                <span className="truncate font-medium text-foreground">{image.file.name}</span>
                <small className="text-[11px] text-muted-foreground">
                  {(image.file.size / 1024 / 1024).toFixed(2)} MB · Chưa tải lên
                </small>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {!images.length && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ImagePlus size={12} aria-hidden="true" />
          Ảnh rõ nét giúp bộ phận phụ trách xác minh nhanh hơn.
        </p>
      )}
    </div>
  );
}
