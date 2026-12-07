'use client';

import { useId, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ALL_UNIT_TYPES, UNIT_TYPE_LABELS } from '@/lib/unit-labels';
import { ApiError } from '@/services/api-client';
import type {
  CreateIncidentTypeInput,
  IncidentTypeItem,
  UpdateIncidentTypeInput,
} from '@/types/admin';
import type { UnitType } from '@/types/enums';
import { incidentTypeSchema } from '../schemas';

type IncidentTypeFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  initialItem?: IncidentTypeItem | null;
  onCreate: (input: CreateIncidentTypeInput) => Promise<void>;
  onUpdate: (id: string, input: UpdateIncidentTypeInput) => Promise<void>;
};

type FieldErrors = Partial<
  Record<'code' | 'name' | 'description' | 'displayOrder' | 'suggestedUnitTypes', string>
>;

function IncidentTypeFormBody({
  mode,
  initialItem,
  onCreate,
  onUpdate,
  onOpenChange,
}: Omit<IncidentTypeFormDialogProps, 'open'>) {
  const formId = useId();
  const [code, setCode] = useState(initialItem?.code ?? '');
  const [name, setName] = useState(initialItem?.name ?? '');
  const [description, setDescription] = useState(initialItem?.description ?? '');
  const [displayOrderText, setDisplayOrderText] = useState(String(initialItem?.displayOrder ?? 0));
  const [suggestedUnitTypes, setSuggestedUnitTypes] = useState<UnitType[]>(
    initialItem?.suggestedUnitTypes ?? [],
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [pending, setPending] = useState(false);

  const availableUnitTypes = ALL_UNIT_TYPES.filter(
    (unitType) => !suggestedUnitTypes.includes(unitType),
  );

  function addUnitType(unitType: UnitType) {
    setSuggestedUnitTypes((prev) => (prev.includes(unitType) ? prev : [...prev, unitType]));
  }

  function removeUnitType(unitType: UnitType) {
    setSuggestedUnitTypes((prev) => prev.filter((item) => item !== unitType));
  }

  function moveUnitType(index: number, direction: -1 | 1) {
    setSuggestedUnitTypes((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setSubmitError('');

    const parsedOrder =
      displayOrderText.trim() === '' ? Number.NaN : Number(displayOrderText.trim());
    const parsed = incidentTypeSchema.safeParse({
      code: code.toUpperCase(),
      name,
      description,
      displayOrder: parsedOrder,
      suggestedUnitTypes,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    const values = parsed.data;
    const normalizedDescription = values.description.trim() ? values.description.trim() : null;

    setPending(true);
    try {
      if (mode === 'create') {
        await onCreate({
          code: values.code,
          name: values.name,
          description: normalizedDescription,
          suggestedUnitTypes: values.suggestedUnitTypes,
          displayOrder: values.displayOrder,
        });
      } else if (initialItem) {
        await onUpdate(initialItem.id, {
          code: values.code,
          name: values.name,
          description: normalizedDescription,
          suggestedUnitTypes: values.suggestedUnitTypes,
          displayOrder: values.displayOrder,
        });
      }
      onOpenChange(false);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'INCIDENT_TYPE_CODE_EXISTS') {
        setErrors({ code: 'Mã loại sự cố này đã tồn tại trong danh mục.' });
      } else {
        setSubmitError(
          cause instanceof Error ? cause.message : 'Chưa thể lưu danh mục loại sự cố.',
        );
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`${formId}-code`}>Mã định danh (CODE) *</Label>
          <Input
            id={`${formId}-code`}
            value={code}
            disabled={pending}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
            }}
            placeholder="FIRE_RESPONSE"
            aria-invalid={Boolean(errors.code)}
          />
          {errors.code && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errors.code}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-order`}>Thứ tự hiển thị</Label>
          <Input
            id={`${formId}-order`}
            type="number"
            min={0}
            value={displayOrderText}
            disabled={pending}
            onChange={(event) => {
              setDisplayOrderText(event.target.value);
              if (errors.displayOrder) setErrors((prev) => ({ ...prev, displayOrder: undefined }));
            }}
            aria-invalid={Boolean(errors.displayOrder)}
          />
          {errors.displayOrder && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errors.displayOrder}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-name`}>Tên loại sự cố *</Label>
        <Input
          id={`${formId}-name`}
          value={name}
          disabled={pending}
          onChange={(event) => {
            setName(event.target.value);
            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          placeholder="Cháy nổ (PCCC)"
          aria-invalid={Boolean(errors.name)}
        />
        {errors.name && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.name}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-description`}>Mô tả hướng dẫn</Label>
        <Textarea
          id={`${formId}-description`}
          rows={3}
          value={description}
          disabled={pending}
          onChange={(event) => {
            setDescription(event.target.value);
            if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
          }}
          placeholder="Mô tả phạm vi áp dụng và lưu ý phân loại cho trực ban..."
          aria-invalid={Boolean(errors.description)}
        />
        {errors.description && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.description}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label>Thứ tự nhóm lực lượng gợi ý điều phối (BR-15)</Label>
        {suggestedUnitTypes.length > 0 ? (
          <ol className="flex flex-col gap-1.5 rounded-lg border border-border bg-secondary/40 p-2.5">
            {suggestedUnitTypes.map((unitType, index) => {
              const label = UNIT_TYPE_LABELS[unitType];
              return (
                <li
                  key={unitType}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {index + 1}
                    </span>
                    <span className="font-medium text-foreground">{label}</span>
                    <span className="text-xs text-muted-foreground">({unitType})</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="size-7 p-0"
                      disabled={pending || index === 0}
                      onClick={() => moveUnitType(index, -1)}
                      aria-label={`Đưa ${label} lên trước`}
                    >
                      <ArrowUp className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="size-7 p-0"
                      disabled={pending || index === suggestedUnitTypes.length - 1}
                      onClick={() => moveUnitType(index, 1)}
                      aria-label={`Đưa ${label} xuống sau`}
                    >
                      <ArrowDown className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="size-7 p-0 text-destructive hover:text-destructive"
                      disabled={pending}
                      onClick={() => removeUnitType(unitType)}
                      aria-label={`Bỏ gợi ý ${label}`}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-xs text-muted-foreground">
            Chưa chọn nhóm lực lượng ưu tiên (hệ thống sẽ hiển thị toàn bộ đơn vị sẵn sàng theo
            khoảng cách).
          </p>
        )}

        {availableUnitTypes.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {availableUnitTypes.map((unitType) => (
              <Button
                key={unitType}
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => addUnitType(unitType)}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {UNIT_TYPE_LABELS[unitType]}
              </Button>
            ))}
          </div>
        )}

        {errors.suggestedUnitTypes && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.suggestedUnitTypes}
          </p>
        )}
      </div>

      {submitError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {submitError}
        </p>
      )}

      <DialogFooter className="mt-2">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          Hủy
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? 'Đang lưu...' : mode === 'create' ? 'Thêm loại sự cố' : 'Lưu thay đổi'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function IncidentTypeFormDialog(props: IncidentTypeFormDialogProps) {
  const isCreate = props.mode === 'create';
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-[32rem]">
        <DialogHeader>
          <DialogTitle>
            {isCreate ? 'Thêm loại sự cố mới' : 'Chỉnh sửa danh mục loại sự cố'}
          </DialogTitle>
          <DialogDescription>
            Cấu hình mã phân loại và thứ tự chuyên môn lực lượng ưu tiên để hệ thống xếp hạng gợi ý
            điều phối chính xác.
          </DialogDescription>
        </DialogHeader>
        {props.open && (
          <IncidentTypeFormBody
            key={props.initialItem?.id ?? 'create'}
            mode={props.mode}
            initialItem={props.initialItem}
            onCreate={props.onCreate}
            onUpdate={props.onUpdate}
            onOpenChange={props.onOpenChange}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
