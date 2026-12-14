'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import type { IncidentPriority, UnitStatus, UnitType } from '@/types/enums';

export type UnitSuggestion = {
  id: string;
  label: string;
  status: UnitStatus;
  type?: UnitType;
  distanceMeters?: number;
  recommended?: boolean;
  area?: string;
};

export type DispatchSelection = {
  priority: IncidentPriority;
  unitId: string;
  unitIds?: string[];
  instruction?: string;
};

type DispatchDialogProps = {
  className?: string;
  title?: string;
  readOnly?: boolean;
  notice?: React.ReactNode;
  trigger?: React.ReactElement;
  returnFocusTo?: HTMLElement | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  incidentCode: string;
  location: string;
  initialPriority?: IncidentPriority;
  units: readonly UnitSuggestion[];
  allowedActions: readonly string[];
  /** Ẩn bộ chọn priority khi gọi từ /incidents/[id] (đổi priority có API & lý do riêng theo BR-12). */
  showPriority?: boolean;
  /** Cho phép chọn nhiều đơn vị AVAILABLE cùng lúc. */
  multiSelect?: boolean;
  /** Hiển thị ô nhập chỉ dẫn điều phối (instruction). */
  showInstruction?: boolean;
  onConfirm: (selection: DispatchSelection) => void | Promise<void>;
  onRequestCancel?: () => void;
};

const priorities: readonly IncidentPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

function formatDistance(meters?: number): string | null {
  if (typeof meters !== 'number' || Number.isNaN(meters)) return null;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function DispatchForm({
  readOnly = false,
  notice,
  units,
  initialPriority = 'HIGH',
  allowedActions,
  showPriority = true,
  multiSelect = false,
  showInstruction = false,
  onConfirm,
  onOpenChange,
  onRequestCancel,
}: Omit<DispatchDialogProps, 'open' | 'incidentCode' | 'location'>) {
  const id = useId();
  const firstAvailable = units.find((unit) => unit.status === 'AVAILABLE')?.id ?? '';
  const [priority, setPriority] = useState<IncidentPriority>(initialPriority);
  const [unitId, setUnitId] = useState(firstAvailable);
  const [selectedIds, setSelectedIds] = useState<string[]>(firstAvailable ? [firstAvailable] : []);
  const [instruction, setInstruction] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const availableIds = new Set(
    units.filter((unit) => unit.status === 'AVAILABLE').map((unit) => unit.id),
  );
  const activeSelection = multiSelect
    ? selectedIds.filter((selected) => availableIds.has(selected))
    : unitId && availableIds.has(unitId)
      ? [unitId]
      : [];

  const hasRecommendations = units.some((unit) => unit.recommended !== undefined);
  const recommendedUnits = hasRecommendations ? units.filter((unit) => unit.recommended) : units;
  const otherUnits = hasRecommendations ? units.filter((unit) => !unit.recommended) : [];

  function toggleMultiUnit(targetId: string) {
    setSelectedIds((prev) =>
      prev.includes(targetId) ? prev.filter((item) => item !== targetId) : [...prev, targetId],
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) return;
    if (!allowedActions.includes('DISPATCH') || pending) return;
    if (activeSelection.length === 0) {
      setError('Vui lòng chọn ít nhất một lực lượng sẵn sàng.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const trimmedInstruction = instruction.trim();
      await onConfirm({
        priority,
        unitId: activeSelection[0],
        ...(multiSelect ? { unitIds: activeSelection } : {}),
        ...(trimmedInstruction ? { instruction: trimmedInstruction } : {}),
      });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thể gửi yêu cầu. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  function renderUnitRow(unit: UnitSuggestion) {
    const disabled = readOnly || unit.status !== 'AVAILABLE' || pending;
    const distance = formatDistance(unit.distanceMeters);
    const selected = multiSelect ? selectedIds.includes(unit.id) : unit.id === unitId;

    if (multiSelect) {
      return (
        <label
          key={unit.id}
          className="unit-option"
          data-selected={selected}
          data-disabled={unit.status !== 'AVAILABLE'}
        >
          <input
            type="checkbox"
            className="size-3.5 accent-primary"
            checked={selected}
            disabled={disabled}
            onChange={() => toggleMultiUnit(unit.id)}
          />
          <span className="flex-1">{unit.label}</span>
          {distance && <span className="text-xs text-muted-foreground">{distance}</span>}
        </label>
      );
    }

    return (
      <label
        key={unit.id}
        className="unit-option"
        data-selected={selected}
        data-disabled={unit.status !== 'AVAILABLE'}
      >
        <RadioGroupItem className="size-3" value={unit.id} disabled={disabled} />
        <span className="flex-1">{unit.label}</span>
        {distance && <span className="text-xs text-muted-foreground">{distance}</span>}
      </label>
    );
  }

  const unitStepLabel = readOnly
    ? 'Lực lượng sẵn sàng theo thứ tự gợi ý:'
    : showPriority
      ? '2. Gợi ý lực lượng sẵn sàng gần nhất:'
      : '1. Chọn lực lượng sẵn sàng để điều phối:';

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {notice}
      {showPriority && (
        <div className="min-w-0">
          <p className="dispatch-label mb-2.5">1. Xác nhận mức độ nghiêm trọng:</p>
          <RadioGroup
            disabled={pending}
            value={priority}
            onValueChange={(value) => {
              if (priorities.includes(value as IncidentPriority))
                setPriority(value as IncidentPriority);
            }}
            aria-label="Mức độ nghiêm trọng"
            className="grid grid-cols-4 gap-2"
          >
            {priorities.map((value) => (
              <label key={value} className="priority-option relative cursor-pointer">
                <RadioGroupItem value={value} id={`${id}-${value}`} className="peer sr-only" />
                <SeverityBadge
                  priority={value}
                  className="w-full peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-data-[state=checked]:outline-2 peer-data-[state=checked]:outline-offset-2 peer-data-[state=checked]:outline-primary"
                />
              </label>
            ))}
          </RadioGroup>
        </div>
      )}

      <div className="min-w-0">
        <p className="dispatch-label mb-2.5">{unitStepLabel}</p>
        {units.length > 0 ? (
          multiSelect ? (
            <div className="flex flex-col gap-3" role="group" aria-label="Lực lượng điều phối">
              {hasRecommendations && recommendedUnits.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-primary">Phù hợp nhất</span>
                  {recommendedUnits.map(renderUnitRow)}
                </div>
              )}
              {hasRecommendations && otherUnits.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Đơn vị sẵn sàng khác
                  </span>
                  {otherUnits.map(renderUnitRow)}
                </div>
              )}
              {!hasRecommendations && units.map(renderUnitRow)}
            </div>
          ) : (
            <RadioGroup
              disabled={pending}
              value={unitId}
              onValueChange={setUnitId}
              aria-label="Lực lượng điều phối"
              className="gap-2.5"
            >
              {hasRecommendations && recommendedUnits.length > 0 && (
                <span className="text-xs font-semibold text-primary">Phù hợp nhất</span>
              )}
              {recommendedUnits.map(renderUnitRow)}
              {hasRecommendations && otherUnits.length > 0 && (
                <>
                  <span className="mt-1 text-xs font-semibold text-muted-foreground">
                    Đơn vị sẵn sàng khác
                  </span>
                  {otherUnits.map(renderUnitRow)}
                </>
              )}
            </RadioGroup>
          )
        ) : (
          <p className="rounded-lg border border-border p-3 text-center text-[13px] text-muted-foreground">
            Chưa có lực lượng được đề xuất.
          </p>
        )}
      </div>

      {showInstruction && (
        <div className="min-w-0">
          <label htmlFor={`${id}-instruction`} className="dispatch-label mb-2 block">
            Chỉ dẫn hiện trường (tùy chọn):
          </label>
          <Textarea
            id={`${id}-instruction`}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="Ví dụ: Tiếp cận từ cổng B, mang theo thiết bị sơ cứu..."
            rows={3}
            disabled={pending}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        {!readOnly && allowedActions.includes('DISPATCH') && (
          <Button type="submit" disabled={pending || activeSelection.length === 0}>
            {pending ? 'Đang gửi...' : 'Xác nhận & Điều phối ngay'}
          </Button>
        )}
        {!readOnly && allowedActions.includes('CANCEL') && onRequestCancel ? (
          <Button type="button" variant="secondary" disabled={pending} onClick={onRequestCancel}>
            Hủy / Báo cáo giả
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        )}
      </div>
    </form>
  );
}

export function DispatchDialog(props: DispatchDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.trigger && <DialogTrigger asChild>{props.trigger}</DialogTrigger>}
      <DialogContent
        className={`safeops-dispatch-dialog ${props.className ?? ''}`}
        showCloseButton={false}
        data-figma-node="25:78"
        onCloseAutoFocus={(event) => {
          if (props.returnFocusTo?.isConnected) {
            event.preventDefault();
            props.returnFocusTo.focus();
          }
        }}
      >
        <DialogHeader className="gap-1.5 text-left">
          <DialogTitle className="text-lg leading-[22px] font-semibold">
            {props.title ?? (props.readOnly ? 'Gợi ý lực lượng' : 'Xác minh & Điều phối sự cố')}
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-4">
            Mã sự cố: {props.incidentCode} — Vị trí: {props.location}
          </DialogDescription>
        </DialogHeader>
        <DispatchForm {...props} />
      </DialogContent>
    </Dialog>
  );
}
