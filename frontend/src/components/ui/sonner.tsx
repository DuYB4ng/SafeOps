'use client';

import { useTheme } from 'next-themes';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from 'lucide-react';

const Toaster = ({ className, style, toastOptions, ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={(resolvedTheme ?? 'light') as ToasterProps['theme']}
      className={['toaster group safeops-toaster', className].filter(Boolean).join(' ')}
      richColors
      closeButton
      duration={5000}
      gap={12}
      offset={{ top: 'calc(var(--header-height) + 1rem)', right: 24, bottom: 24, left: 24 }}
      mobileOffset={{
        top: 'calc(var(--header-height) + 0.75rem)',
        right: 16,
        bottom: 16,
        left: 16,
      }}
      containerAriaLabel="Thông báo hệ thống"
      icons={{
        success: <CircleCheckIcon className="size-5" aria-hidden="true" />,
        info: <InfoIcon className="size-5" aria-hidden="true" />,
        warning: <TriangleAlertIcon className="size-5" aria-hidden="true" />,
        error: <OctagonXIcon className="size-5" aria-hidden="true" />,
        loading: <Loader2Icon className="size-5 animate-spin" aria-hidden="true" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': '0.875rem',
          ...style,
        } as React.CSSProperties
      }
      toastOptions={{
        ...toastOptions,
        classNames: {
          toast: 'cn-toast',
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
