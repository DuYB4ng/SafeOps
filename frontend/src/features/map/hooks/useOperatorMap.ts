'use client';

import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { unitsApi } from '@/services/units.service';
import { incidentsReadApi } from '@/services/incidents-read.service';
import type { IncidentDetail, IncidentSummary } from '@/types/incidents';
import type { MapIncident, MapUnit, MapIncidentType } from '@/types/map';
import { normalizeVietnameseSearch } from '@/lib/search';
import { distanceMeters } from '@/lib/map/geometry';
const mapCenter = { latitude: 10.7625, longitude: 106.66 };
function incidentView(item: IncidentSummary | IncidentDetail): MapIncident {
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

export function useOperatorMap() {
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [radius, setRadius] = useState('ALL');
  const [tab, setTab] = useState('incidents');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const incidentQuery = useQuery({
    queryKey: queryKeys.incidents.list({ limit: 100 }),
    queryFn: incidentsReadApi.list,
  });
  const unitsQuery = useQuery({
    queryKey: queryKeys.units.list({ limit: 100 }),
    queryFn: () => unitsApi.list({ limit: 100 }),
  });
  const detailQuery = useQuery({
    queryKey: queryKeys.incidents.detail(selectedId ?? ''),
    queryFn: () => incidentsReadApi.detail(selectedId!),
    enabled: !!selectedId,
  });
  const mapIncidents = incidentQuery.data?.data.map(incidentView) ?? [];
  const mapUnits: MapUnit[] = (unitsQuery.data?.data ?? []).flatMap((item) =>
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
  const [mobileView, setMobileView] = useState('map');
  const [showUnits, setShowUnits] = useState(true);
  const query = normalizeVietnameseSearch(search);
  const incidents = mapIncidents.filter(
    (item) =>
      (priority === 'ALL' || item.priority === priority) &&
      (category === 'ALL' || item.category === category) &&
      (status === 'ALL' || item.status === status) &&
      normalizeVietnameseSearch(`${item.code} ${item.title} ${item.location}`).includes(query) &&
      (radius === 'ALL' || distanceMeters(mapCenter, item) <= Number(radius)),
  );
  const units = mapUnits.filter((item) =>
    normalizeVietnameseSearch(`${item.name} ${item.code} ${item.assignment}`).includes(query),
  );
  const baseSelected = incidents.find((item) => item.id === selectedId) ?? null;
  const selected = baseSelected && detailQuery.data ? incidentView(detailQuery.data) : baseSelected;
  const selectIncident = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      setMobileView('map');
    },
    [setSelectedId, setMobileView],
  );
  function updateFilter(
    field: 'search' | 'priority' | 'status' | 'category' | 'radius',
    value: string,
  ) {
    ({
      search: setSearch,
      priority: setPriority,
      status: setStatus,
      category: setCategory,
      radius: setRadius,
    })[field](value);
    setPage(1);
  }
  function resetFilters() {
    setSearch('');
    setPriority('ALL');
    setStatus('ALL');
    setCategory('ALL');
    setRadius('ALL');
    setPage(1);
  }
  return {
    loading: incidentQuery.isPending || unitsQuery.isPending,
    error: incidentQuery.error?.message || unitsQuery.error?.message || detailQuery.error?.message,
    reload: () => {
      void incidentQuery.refetch();
      void unitsQuery.refetch();
      if (selectedId) void detailQuery.refetch();
    },
    totalIncidents: incidentQuery.data?.meta.total ?? 0,
    totalUnits: unitsQuery.data?.meta.total ?? 0,
    search,
    priority,
    status,
    category,
    radius,
    tab,
    setTab,
    page,
    setPage,
    mobileView,
    setMobileView,
    showUnits,
    setShowUnits,
    incidents,
    units,
    selected,
    selectIncident,
    updateFilter,
    resetFilters,
    pageItems: incidents.slice((page - 1) * 4, page * 4),
    pageCount: Math.max(1, Math.ceil(incidents.length / 4)),
  };
}
