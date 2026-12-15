import type { IncidentDetail, IncidentSummary } from '@/types/incidents';
import type { MapIncident, MapIncidentType, MapUnit } from '@/types/map';
import type { UnitRecord } from '@/types/units';

export function incidentMapView(item: IncidentSummary | IncidentDetail): MapIncident {
  const categories = ['FIRE', 'SECURITY', 'INFRASTRUCTURE', 'MEDICAL', 'OTHER'];
  return {
    id: item.id,
    code: item.code,
    title: item.title,
    latitude: item.latitude,
    longitude: item.longitude,
    description: 'description' in item ? (item.description ?? '') : '',
    location: item.locationDescription ?? `${item.latitude}, ${item.longitude}`,
    category: (categories.includes(item.incidentType?.code ?? '')
      ? item.incidentType!.code
      : 'OTHER') as MapIncidentType,
    status: item.status,
    priority: item.priority,
    receivedAt: item.createdAt,
    clusterable: true,
    allowedActions: 'allowedActions' in item ? item.allowedActions : [],
    suggestions: [],
  };
}

export function unitMapViews(items: readonly UnitRecord[]): MapUnit[] {
  return items.flatMap((item) =>
    item.latitude === null || item.longitude === null
      ? []
      : [
          {
            id: item.id,
            name: item.name,
            code: item.type,
            assignment: item.area ?? 'Chưa có khu vực',
            status: item.status,
            latitude: item.latitude,
            longitude: item.longitude,
          },
        ],
  );
}
