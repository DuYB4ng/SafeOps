'use client';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ALL_UNIT_TYPES, UNIT_TYPE_LABELS } from '@/lib/unit-labels';
import type { UnitInput, UnitRecord } from '@/types/units';
import type { UnitType } from '@/types/enums';
import { useUnitMutations } from '@/hooks/useUnits';

export function UnitEditor({
  unit,
  mode,
  onClose,
}: {
  unit?: UnitRecord;
  mode: 'create' | 'edit' | 'location';
  onClose: () => void;
}) {
  const id = useId();
  const mutations = useUnitMutations();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [values, setValues] = useState({
    name: unit?.name ?? '',
    type: unit?.type ?? 'SECURITY',
    area: unit?.area ?? '',
    contactInfo: unit?.contactInfo ?? '',
    latitude: unit?.latitude?.toString() ?? '',
    longitude: unit?.longitude?.toString() ?? '',
  });
  const title =
    mode === 'location'
      ? 'Cập nhật vị trí'
      : mode === 'edit'
        ? 'Chỉnh sửa lực lượng'
        : 'Thêm lực lượng';
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    const latitude = values.latitude.trim() === '' ? null : Number(values.latitude);
    const longitude = values.longitude.trim() === '' ? null : Number(values.longitude);
    if (
      mode !== 'edit' &&
      ((latitude === null) !== (longitude === null) ||
        (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
        (longitude !== null &&
          (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)))
    ) {
      setError('Nhập đủ cặp tọa độ hợp lệ hoặc để trống cả hai.');
      return;
    }
    setPending(true);
    try {
      if (mode === 'location' && unit)
        await mutations.location.mutateAsync({
          id: unit.id,
          latitude,
          longitude,
          version: unit.version,
        });
      else {
        const body: UnitInput = {
          name: values.name.trim(),
          type: values.type,
          area: values.area.trim() || null,
          contactInfo: values.contactInfo.trim() || null,
          ...(mode === 'create' ? { latitude, longitude } : {}),
        };
        if (mode === 'edit' && unit)
          await mutations.update.mutateAsync({
            id: unit.id,
            body: { ...body, version: unit.version },
          });
        else await mutations.create.mutateAsync(body);
      }
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được thay đổi.');
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {unit?.name ?? 'Lực lượng mới bắt đầu ở trạng thái ngoài ca.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="grid gap-4">
          {mode !== 'location' && (
            <>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-name`}>Tên lực lượng</Label>
                <Input
                  id={`${id}-name`}
                  value={values.name}
                  onChange={(e) => setValues({ ...values, name: e.target.value })}
                  required
                  maxLength={255}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-type`}>Chuyên môn</Label>
                <select
                  id={`${id}-type`}
                  className="rounded-md border border-input bg-background p-2"
                  value={values.type}
                  onChange={(e) => setValues({ ...values, type: e.target.value as UnitType })}
                >
                  {ALL_UNIT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {UNIT_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </div>
              {(['area', 'contactInfo'] as const).map((key) => (
                <div className="grid gap-2" key={key}>
                  <Label htmlFor={`${id}-${key}`}>
                    {key === 'area' ? 'Khu vực phụ trách' : 'Thông tin liên lạc'}
                  </Label>
                  <Input
                    id={`${id}-${key}`}
                    maxLength={255}
                    value={values[key]}
                    onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                  />
                </div>
              ))}
            </>
          )}
          {mode !== 'edit' && (
            <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm">Vị trí ứng trực</legend>
              {(['latitude', 'longitude'] as const).map((key) => (
                <div className="grid gap-2" key={key}>
                  <Label htmlFor={`${id}-${key}`}>{key === 'latitude' ? 'Vĩ độ' : 'Kinh độ'}</Label>
                  <Input
                    id={`${id}-${key}`}
                    type="number"
                    step="0.0000001"
                    min={key === 'latitude' ? -90 : -180}
                    max={key === 'latitude' ? 90 : 180}
                    value={values[key]}
                    onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                  />
                </div>
              ))}
            </fieldset>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Hủy
            </Button>
            <Button disabled={pending}>{pending ? 'Đang lưu...' : 'Lưu thay đổi'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
