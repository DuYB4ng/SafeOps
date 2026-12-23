'use client';

import { create } from 'zustand';
import { DEFAULT_MAP_CENTER } from '@/lib/locations';
import type { GeoPoint } from '@/types/geo';

type AreaState = {
  center: GeoPoint;
  centerLabel: string;
  radius: number;
};

const initial: AreaState = {
  center: DEFAULT_MAP_CENTER,
  centerLabel: 'Khu vực TP.HCM',
  radius: 1000,
};

export const useReporterAreaMapStore = create<
  AreaState & {
    update: (values: Partial<AreaState>) => void;
    reset: () => void;
  }
>((set) => ({ ...initial, update: (values) => set(values), reset: () => set(initial) }));
