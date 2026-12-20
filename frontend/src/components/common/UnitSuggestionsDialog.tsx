'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { unitsApi } from '@/services/units.service';
import { dispatchesApi } from '@/services/dispatches.service';
import { ApiError } from '@/services/api-client';
import { queryKeys } from '@/lib/query-keys';
import { Button } from '@/components/ui/button';
import { DispatchDialog } from './DispatchDialog';

export function UnitSuggestionsDialog({
  incident,
  open,
  onOpenChange,
  returnFocusTo,
  mode = 'suggestions',
}: {
  incident: { id: string; code: string; location: string; allowedActions: readonly string[] };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusTo?: HTMLElement | null;
  mode?: 'suggestions' | 'dispatch';
}) {
  const client = useQueryClient();
  const create = useMutation({
    mutationFn: dispatchesApi.create,
    onSuccess: async () => {
      await Promise.all(
        [
          queryKeys.incidents.all,
          queryKeys.dispatches.all,
          queryKeys.units.all,
          queryKeys.map.all,
          queryKeys.myTasks.all,
          queryKeys.dashboard.all,
          queryKeys.statistics.all,
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
  });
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
      readOnly={mode === 'suggestions'}
      title={mode === 'dispatch' ? 'Điều phối lực lượng' : undefined}
      showInstruction={mode === 'dispatch'}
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
      onConfirm={async ({ unitId, instruction }) => {
        try {
          await create.mutateAsync({ incidentId: incident.id, unitId, instruction });
        } catch (cause) {
          if (cause instanceof ApiError) {
            if (cause.code === 'UNIT_NOT_AVAILABLE' || cause.code === 'INCIDENT_NOT_DISPATCHABLE') {
              void client.invalidateQueries({ queryKey: queryKeys.units.all });
              void client.invalidateQueries({ queryKey: queryKeys.incidents.all });
            }
            const messages: Record<string, string> = {
              UNIT_NOT_AVAILABLE:
                'Lực lượng vừa nhận nhiệm vụ hoặc đã ngoài ca. Hãy chọn lực lượng khác.',
              INCIDENT_NOT_DISPATCHABLE:
                'Sự cố hiện không còn cho phép điều phối. Hãy tải lại thông tin.',
            };
            throw new Error(messages[cause.code] ?? cause.message);
          }
          throw cause;
        }
      }}
    />
  );
}
