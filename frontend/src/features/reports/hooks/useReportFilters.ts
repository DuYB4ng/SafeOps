'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { reportApi } from '../api';

function vietnamMidnight(date: string, followingDay = false) {
  const time = new Date(`${date}T00:00:00+07:00`).getTime();
  return new Date(time + (followingDay ? 86_400_000 : 0)).toISOString();
}

export function useReportFilters(initialSearch = '') {
  const { user } = useAuth();
  const [filters, setFilters] = useState({
    search: initialSearch,
    status: 'ALL',
    category: 'ALL',
    startDate: '',
    endDate: '',
  });
  const [page, setPage] = useState(1);
  const { search, status, category, startDate, endDate } = filters;
  const dateError = Boolean(startDate && endDate && startDate > endDate);
  const params = new URLSearchParams({ page: String(page), limit: '10' });
  if (search.trim()) params.set('q', search.trim());
  if (status !== 'ALL') params.set('status', status);
  if (category !== 'ALL') params.set('incidentTypeId', category);
  if (startDate) params.set('from', vietnamMidnight(startDate));
  if (endDate) params.set('before', vietnamMidnight(endDate, true));

  const result = useQuery({
    queryKey: queryKeys.reports.list({ userId: user?.id, params: params.toString() }),
    queryFn: ({ signal }) => reportApi.list(params, signal),
    enabled: Boolean(user) && !dateError,
  });
  const types = useQuery({
    queryKey: queryKeys.incidentTypes.list({ reporter: user?.id }),
    queryFn: ({ signal }) => reportApi.types(signal),
    enabled: Boolean(user),
  });

  function changeFilter(field: keyof typeof filters, value: string) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function resetFilters() {
    setFilters({ search: '', status: 'ALL', category: 'ALL', startDate: '', endDate: '' });
    setPage(1);
  }

  return { ...filters, page, setPage, dateError, changeFilter, resetFilters, result, types };
}
