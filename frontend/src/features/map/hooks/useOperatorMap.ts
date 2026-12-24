'use client';

import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { mapDataApi } from '@/services/map-data.service';
import { incidentsReadApi } from '@/services/incidents-read.service';
import { routingApi } from '@/services/routing.service';
import { incidentMapView, unitMapViews } from '@/lib/map/live-map';
import { normalizeVietnameseSearch } from '@/lib/search';
import { distanceMeters } from '@/lib/map/geometry';
import { OPERATOR_MAP_CENTER as mapCenter } from '@/lib/map/config';
import type { MapActiveRoute } from '@/types/routing';

export function useOperatorMap() {
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [radius, setRadius] = useState('ALL');
  const [tab, setTab] = useState('incidents');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [routeUnitId, setRouteUnitId] = useState<string | null>(null);
  const incidentQuery = useQuery({
    queryKey: queryKeys.incidents.list({ view: 'map', scope: 'open' }),
    queryFn: ({ signal }) => mapDataApi.incidents(signal),
  });
  const unitsQuery = useQuery({
    queryKey: queryKeys.units.list({ view: 'map' }),
    queryFn: ({ signal }) => mapDataApi.units(signal),
  });
  const detailQuery = useQuery({
    queryKey: queryKeys.incidents.detail(selectedId ?? ''),
    queryFn: ({ signal }) => incidentsReadApi.detail(selectedId!, { signal }),
    enabled: !!selectedId,
  });
  const mapIncidents = incidentQuery.data?.map(incidentMapView) ?? [];
  const mapUnits = unitMapViews(unitsQuery.data ?? []);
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
  const selected =
    baseSelected && detailQuery.data ? incidentMapView(detailQuery.data) : baseSelected;

  const routeUnit =
    selected && routeUnitId ? (mapUnits.find((item) => item.id === routeUnitId) ?? null) : null;

  const routeQuery = useQuery({
    queryKey: queryKeys.routing.directions({
      unitId: routeUnit?.id ?? '',
      originLat: routeUnit?.latitude ?? 0,
      originLng: routeUnit?.longitude ?? 0,
      incidentId: selected?.id ?? '',
      destinationLat: selected?.latitude ?? 0,
      destinationLng: selected?.longitude ?? 0,
    }),
    queryFn: ({ signal }) =>
      routingApi.directions(
        {
          originLat: routeUnit!.latitude,
          originLng: routeUnit!.longitude,
          destinationLat: selected!.latitude,
          destinationLng: selected!.longitude,
        },
        { signal },
      ),
    enabled: Boolean(selected && routeUnit),
    retry: false,
  });

  const activeRoute: MapActiveRoute | null =
    selected && routeUnit && routeQuery.data
      ? {
          unitId: routeUnit.id,
          unitName: routeUnit.name,
          incidentId: selected.id,
          incidentCode: selected.code,
          directions: routeQuery.data,
        }
      : null;

  const pageCount = Math.max(1, Math.ceil(incidents.length / 4));
  const visiblePage = Math.min(page, pageCount);
  const selectIncident = useCallback(
    (id: string | null) => {
      setSelectedId((prev) => {
        if (prev !== id) {
          setRouteUnitId(null);
        }
        return id;
      });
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
    totalIncidents: mapIncidents.length,
    totalUnits: unitsQuery.data?.length ?? 0,
    search,
    priority,
    status,
    category,
    radius,
    tab,
    setTab,
    page: visiblePage,
    setPage,
    mobileView,
    setMobileView,
    showUnits,
    setShowUnits,
    incidents,
    allUnits: mapUnits,
    units,
    selected,
    selectedDetail: baseSelected ? detailQuery.data : undefined,
    detailLoading: detailQuery.isFetching,
    routeUnitId: routeUnit?.id ?? null,
    setRouteUnitId,
    activeRoute,
    routeLoading: Boolean(routeUnit && routeQuery.isFetching),
    routeError: routeUnit && routeQuery.isError ? routeQuery.error.message : null,
    retryRoute: () => {
      void routeQuery.refetch();
    },
    selectIncident,
    updateFilter,
    resetFilters,
    pageItems: incidents.slice((visiblePage - 1) * 4, visiblePage * 4),
    pageCount,
  };
}
