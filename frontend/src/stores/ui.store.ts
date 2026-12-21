'use client';

import { create } from 'zustand';
import type { IncidentPriority, IncidentStatus } from '@/types/enums';
import type { AlertCreatedPayload, SlaBreachedPayload } from '@/types/socket-events';
import type { ConnectionStatus } from '@/types/ui';

export type MapFilterState = {
  priorities: IncidentPriority[];
  statuses: IncidentStatus[];
  radiusMeters: number | null;
  showUnits: boolean;
};

type UiStoreState = {
  sidebarOpen: boolean;
  connectionStatus: ConnectionStatus;
  selectedMapIncidentId: string | null;
  mapFilters: MapFilterState;
  slaAlerts: SlaBreachedPayload[];
  criticalAlerts: AlertCreatedPayload[];
  alertSoundEnabled: boolean;
  setAlertSoundEnabled: (enabled: boolean) => void;
  pushCriticalAlert: (alert: AlertCreatedPayload) => void;
  dismissCriticalAlert: (eventId: string) => void;
  clearCriticalAlerts: () => void;

  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setSelectedMapIncidentId: (id: string | null) => void;
  setMapFilters: (partial: Partial<MapFilterState>) => void;
  resetMapFilters: () => void;
  pushSlaAlert: (alert: SlaBreachedPayload) => void;
  dismissSlaAlert: (eventId: string) => void;
  clearSlaAlerts: () => void;
};

const defaultMapFilters: MapFilterState = {
  priorities: [],
  statuses: [],
  radiusMeters: null,
  showUnits: true,
};

export const useUiStore = create<UiStoreState>((set) => ({
  sidebarOpen: false,
  connectionStatus: 'disconnected',
  selectedMapIncidentId: null,
  mapFilters: defaultMapFilters,
  slaAlerts: [],
  criticalAlerts: [],
  alertSoundEnabled: false,
  setAlertSoundEnabled: (alertSoundEnabled) => set({ alertSoundEnabled }),
  pushCriticalAlert: (alert) =>
    set((state) => ({
      criticalAlerts: state.criticalAlerts.some((item) => item.eventId === alert.eventId)
        ? state.criticalAlerts
        : [alert, ...state.criticalAlerts].slice(0, 10),
    })),
  dismissCriticalAlert: (eventId) =>
    set((state) => ({
      criticalAlerts: state.criticalAlerts.filter((item) => item.eventId !== eventId),
    })),
  clearCriticalAlerts: () => set({ criticalAlerts: [] }),

  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setSelectedMapIncidentId: (selectedMapIncidentId) => set({ selectedMapIncidentId }),
  setMapFilters: (partial) => set((state) => ({ mapFilters: { ...state.mapFilters, ...partial } })),
  resetMapFilters: () => set({ mapFilters: defaultMapFilters }),
  pushSlaAlert: (alert) =>
    set((state) => {
      if (state.slaAlerts.some((item) => item.eventId === alert.eventId)) return state;
      return { slaAlerts: [alert, ...state.slaAlerts].slice(0, 10) };
    }),
  dismissSlaAlert: (eventId) =>
    set((state) => ({
      slaAlerts: state.slaAlerts.filter((item) => item.eventId !== eventId),
    })),
  clearSlaAlerts: () => set({ slaAlerts: [] }),
}));
