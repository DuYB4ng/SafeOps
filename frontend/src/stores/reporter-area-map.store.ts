'use client';

import { create } from 'zustand';
import { UTH_MAIN_CAMPUS } from '@/lib/locations';
import type { GeoPoint } from '@/types/geo';

type AreaState = {
  center: GeoPoint;
  centerLabel: string;
  radius: number;
};

const initial: AreaState = {
  center: { latitude: UTH_MAIN_CAMPUS.latitude, longitude: UTH_MAIN_CAMPUS.longitude },
  centerLabel: 'UTH — Cơ sở chính, số 2 Võ Oanh',
  radius: 1000,
};

export const useReporterAreaMapStore = create<
  AreaState & {
    update: (values: Partial<AreaState>) => void;
    reset: () => void;
  }
>((set) => ({ ...initial, update: (values) => set(values), reset: () => set(initial) }));
