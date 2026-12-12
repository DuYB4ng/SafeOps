'use client';
import { useQuery } from '@tanstack/react-query';
import { unitsApi } from '@/services/units.service';
import { queryKeys } from '@/lib/query-keys';
import { Button } from '@/components/ui/button';
import { DispatchDialog } from './DispatchDialog';

export function UnitSuggestionsDialog({
  incident,
  open,
  onOpenChange,
  returnFocusTo,
}: {
  incident: { id: string; code: string; location: string; allowedActions: readonly string[] };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusTo?: HTMLElement | null;
}) {
  const query = useQuery({
    queryKey: queryKeys.units.suggestions(incident.id),
    queryFn: () => unitsApi.suggestions(incident.id),
    enabled: open,
  });
  const notice = query.isPending ? (
    <p role="status">Đang tải gợi ý lực lượng...</p>
  ) : query.isError ? (
    <div role="alert">
      <p>{query.error.message}</p>
      <Button variant="outline" onClick={() => void query.refetch()}>
        Thử lại
      </Button>
    </div>
  ) : null;
  return (
    <DispatchDialog
      readOnly
      open={open}
      onOpenChange={onOpenChange}
      incidentCode={incident.code}
      location={incident.location}
      allowedActions={incident.allowedActions}
      showPriority={false}
      returnFocusTo={returnFocusTo}
      notice={notice}
      units={
        query.data?.data.map((unit) => ({
          id: unit.id,
          label: `${unit.name}${unit.distanceMeters === null ? ' · Chưa có vị trí' : ''}`,
          status: unit.status,
          type: unit.type,
          recommended: unit.recommended,
          distanceMeters: unit.distanceMeters ?? undefined,
        })) ?? []
      }
      onConfirm={() => undefined}
    />
  );
}
