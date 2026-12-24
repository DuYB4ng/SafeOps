// Khóa TanStack Query tập trung theo Quy tắc 20 mục 3 & realtime-events.md mục 6.2.

export const queryKeys = {
  auth: {
    me: (userId: string, revision: number) => ['auth', 'me', userId, revision] as const,
  },
  alerts: {
    all: ['alerts'] as const,
    list: (filters?: Record<string, unknown>) => ['alerts', 'list', filters ?? {}] as const,
    detail: (id: string) => ['alerts', 'detail', id] as const,
    duplicates: (id: string) => ['alerts', 'duplicates', id] as const,
  },
  reports: {
    all: ['reports'] as const,
    list: (filters?: Record<string, unknown>) => ['reports', 'list', filters ?? {}] as const,
    detail: (id: string) => ['reports', 'detail', id] as const,
  },
  incidents: {
    all: ['incidents'] as const,
    list: (filters?: Record<string, unknown>) => ['incidents', 'list', filters ?? {}] as const,
    detail: (id: string) => ['incidents', id] as const,
    logs: (id: string) => ['incidents', id, 'logs'] as const,
  },
  dispatches: {
    all: ['dispatches'] as const,
    byIncident: (incidentId: string) => ['dispatches', 'incident', incidentId] as const,
  },
  myTasks: {
    all: ['my-tasks'] as const,
    list: (filters?: Record<string, unknown>) => ['my-tasks', 'list', filters ?? {}] as const,
    detail: (id: string) => ['my-tasks', id] as const,
  },
  units: {
    all: ['units'] as const,
    list: (filters?: Record<string, unknown>) => ['units', 'list', filters ?? {}] as const,
    detail: (id: string) => ['units', id] as const,
    suggestions: (incidentId: string) => ['units', 'suggestions', incidentId] as const,
  },
  incidentTypes: {
    all: ['incident-types'] as const,
    list: (filters?: Record<string, unknown>) => ['incident-types', 'list', filters ?? {}] as const,
    detail: (id: string) => ['incident-types', id] as const,
  },
  users: {
    all: ['users'] as const,
    list: (filters?: Record<string, unknown>) => ['users', 'list', filters ?? {}] as const,
    detail: (id: string) => ['users', id] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    list: (filters?: Record<string, unknown>) => ['notifications', 'list', filters ?? {}] as const,
    unreadCount: () => ['notifications', 'unread-count'] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    summary: (filters?: Record<string, unknown>) =>
      ['dashboard', 'summary', filters ?? {}] as const,
  },
  statistics: {
    all: ['statistics'] as const,
    byType: (filters?: Record<string, unknown>) =>
      ['statistics', 'incidents-by-type', filters ?? {}] as const,
    timeline: (filters?: Record<string, unknown>) =>
      ['statistics', 'incidents-timeline', filters ?? {}] as const,
    overview: (filters?: Record<string, unknown>) =>
      ['statistics', 'overview', filters ?? {}] as const,
    responseTimes: (filters?: Record<string, unknown>) =>
      ['statistics', 'response-times', filters ?? {}] as const,
    slaBreaches: (filters?: Record<string, unknown>) =>
      ['statistics', 'sla-breaches', filters ?? {}] as const,
  },
  map: {
    all: ['map'] as const,
    snapshot: (filters?: Record<string, unknown>) => ['map', 'snapshot', filters ?? {}] as const,
  },
  routing: {
    all: ['routing'] as const,
    status: () => ['routing', 'status'] as const,
    directions: (params: Record<string, unknown>) => ['routing', 'directions', params] as const,
  },
  places: {
    search: (params: Record<string, unknown>) => ['places', 'search', params] as const,
    reverse: (params: Record<string, unknown>) => ['places', 'reverse', params] as const,
  },
} as const;
