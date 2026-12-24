'use client';

import { Loader2 } from 'lucide-react';
import { AppShell } from './AppShell';

export function AppShellLoadingFallback({ title }: { title?: string }) {
  return (
    <AppShell title={title}>
      <div
        role="status"
        aria-live="polite"
        aria-label="Đang tải nội dung"
        className="relative min-h-[60vh] w-full overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none grid select-none gap-5 opacity-55 blur-[2px]"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="h-7 w-52 animate-pulse rounded-lg bg-muted" />
            <div className="h-9 w-32 animate-pulse rounded-lg bg-muted" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-xl border border-border bg-card/80"
              />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-xl border border-border bg-card/80" />
        </div>

        <div className="absolute inset-0 flex items-center justify-center bg-background/35 backdrop-blur-[2px]">
          <div className="flex items-center gap-2.5 rounded-full border border-border bg-card/90 px-4 py-2 text-xs font-medium text-muted-foreground shadow-sm">
            <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
            <span>Đang tải nội dung…</span>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
