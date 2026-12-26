'use client';

import { useEffect, useRef } from 'react';
import type { VariantProps } from 'class-variance-authority';
import { Badge, type badgeVariants } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface MarqueeBadgeProps extends VariantProps<typeof badgeVariants> {
  label: string;
  className?: string;
}

export function MarqueeBadge({ label, variant = 'outline', className }: MarqueeBadgeProps) {
  const viewportRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    const text = textRef.current;
    if (!viewport || !text) return;

    const measure = () => {
      const overflow = Math.ceil(text.scrollWidth - viewport.clientWidth);
      if (overflow > 1) {
        const durationSec = Math.max(4.5, Number((overflow / 26 + 2.4).toFixed(2)));
        viewport.dataset.overflow = 'true';
        text.style.setProperty('--marquee-distance', `-${overflow}px`);
        text.style.setProperty('--marquee-duration', `${durationSec}s`);
      } else {
        delete viewport.dataset.overflow;
        text.style.removeProperty('--marquee-distance');
        text.style.removeProperty('--marquee-duration');
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(text);
    void document.fonts?.ready.then(measure);

    return () => {
      observer.disconnect();
    };
  }, [label]);

  return (
    <Badge
      variant={variant}
      title={label}
      className={cn('w-auto max-w-full justify-start px-2.5', className)}
    >
      <span
        ref={viewportRef}
        data-slot="marquee-viewport"
        className="safeops-badge-marquee-viewport"
      >
        <span ref={textRef} data-slot="marquee-text" className="safeops-badge-marquee-text">
          {label}
        </span>
      </span>
    </Badge>
  );
}
