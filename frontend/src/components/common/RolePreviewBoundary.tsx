'use client';

import type { ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

/** Opt-in UI preview; does not alter route permissions or the existing map. */
export function RolePreviewBoundary({
  preview,
  fallback,
}: {
  preview: ReactNode;
  fallback: ReactNode;
}) {
  const { user } = useAuth();
  const search = useSearchParams();
  return user?.role === 'OPERATOR' && search.get('preview') === '1' ? preview : fallback;
}
