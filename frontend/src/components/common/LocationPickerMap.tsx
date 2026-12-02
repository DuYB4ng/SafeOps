'use client';

import dynamic from 'next/dynamic';
import type { LocationPickerMapProps } from './LocationPickerMapClient';

const LocationPickerMapClient = dynamic(() => import('./LocationPickerMapClient'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[280px] w-full items-center justify-center rounded-lg border border-border bg-secondary text-sm text-muted-foreground">
      Đang tải bản đồ...
    </div>
  ),
});

export function LocationPickerMap(props: LocationPickerMapProps) {
  return <LocationPickerMapClient {...props} />;
}

export type { LocationPickerMapProps };
