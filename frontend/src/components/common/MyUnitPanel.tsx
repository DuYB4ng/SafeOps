'use client';
import { Button } from '@/components/ui/button';
import { useUnit } from '@/hooks/useUnits';
import { UnitControls } from './UnitControls';
import { UNIT_STATUS_LABELS } from '@/lib/unit-labels';

export function MyUnitPanel({ unitId }: { unitId: string | null }) {
  const query = useUnit(unitId);
  if (!unitId)
    return <p role="alert">Tài khoản chưa được gán đơn vị. Vui lòng liên hệ điều phối viên.</p>;
  if (query.isPending) return <p role="status">Đang tải ca trực...</p>;
  if (query.isError)
    return (
      <div role="alert">
        <p>{query.error.message}</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          Tải lại ca trực
        </Button>
      </div>
    );
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Đơn vị của tôi · {query.data.name}</h2>
      <p>{UNIT_STATUS_LABELS[query.data.status]}</p>
      <UnitControls unit={query.data} />
    </section>
  );
}
