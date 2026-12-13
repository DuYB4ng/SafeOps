'use client';

import { useId, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { SeverityBadge } from '@/components/common/SeverityBadge';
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/services/api-client';
import { locateReporter } from '@/services/geolocation.service';
import type { IncidentPriority } from '@/types/enums';
import type {
  CreateIncidentInput,
  IncidentDetail,
  IncidentTypeSummary,
  UpdateIncidentInput,
} from '@/types/incidents';
import { createIncidentSchema, editIncidentSchema, INCIDENT_PRIORITIES } from '../schemas';

const DEFAULT_LAT = 10.7625;
const DEFAULT_LNG = 106.66;

type IncidentFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  initialIncident?: IncidentDetail | null;
  incidentTypes: readonly IncidentTypeSummary[];
  onCreate: (input: CreateIncidentInput) => Promise<void>;
  onUpdate: (id: string, input: UpdateIncidentInput) => Promise<void>;
};

type FieldErrors = Partial<
  Record<
    | 'title'
    | 'incidentTypeId'
    | 'priority'
    | 'latitude'
    | 'longitude'
    | 'locationDescription'
    | 'description',
    string
  >
>;

function IncidentFormBody({
  mode,
  initialIncident,
  incidentTypes,
  onCreate,
  onUpdate,
  onOpenChange,
}: Omit<IncidentFormDialogProps, 'open'>) {
  const formId = useId();
  const [title, setTitle] = useState(initialIncident?.title ?? '');
  const [incidentTypeId, setIncidentTypeId] = useState(
    initialIncident?.incidentType?.id ?? incidentTypes[0]?.id ?? '',
  );
  const [priority, setPriority] = useState<IncidentPriority>(initialIncident?.priority ?? 'HIGH');
  const [latText, setLatText] = useState(String(initialIncident?.latitude ?? DEFAULT_LAT));
  const [lngText, setLngText] = useState(String(initialIncident?.longitude ?? DEFAULT_LNG));
  const [locationDescription, setLocationDescription] = useState(
    initialIncident?.locationDescription ?? '',
  );
  const [description, setDescription] = useState(initialIncident?.description ?? '');
  const [locating, setLocating] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [pending, setPending] = useState(false);

  const parsedLat = Number(latText);
  const parsedLng = Number(lngText);
  const mapPoint =
    latText.trim() !== '' &&
    lngText.trim() !== '' &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180
      ? { latitude: parsedLat, longitude: parsedLng }
      : null;

  async function handleLocate() {
    if (locating || pending) return;
    setLocating(true);
    try {
      const point = await locateReporter();
      setLatText(String(Number(point.latitude.toFixed(6))));
      setLngText(String(Number(point.longitude.toFixed(6))));
      setErrors((prev) => ({ ...prev, latitude: undefined, longitude: undefined }));
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : 'Không thể lấy vị trí GPS hiện tại.');
    } finally {
      setLocating(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setSubmitError('');

    const rawLat = latText.trim() === '' ? Number.NaN : Number(latText.trim());
    const rawLng = lngText.trim() === '' ? Number.NaN : Number(lngText.trim());

    if (mode === 'create') {
      const parsed = createIncidentSchema.safeParse({
        title,
        description,
        incidentTypeId,
        priority,
        latitude: rawLat,
        longitude: rawLng,
        locationDescription,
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

      setPending(true);
      try {
        const data = parsed.data;
        await onCreate({
          title: data.title,
          description: data.description.trim() ? data.description.trim() : null,
          incidentTypeId: data.incidentTypeId,
          priority: data.priority,
          latitude: Number(data.latitude.toFixed(7)),
          longitude: Number(data.longitude.toFixed(7)),
          locationDescription: data.locationDescription ? data.locationDescription : null,
        });
        onOpenChange(false);
      } catch (cause) {
        setSubmitError(cause instanceof Error ? cause.message : 'Chưa thể tạo sự cố mới.');
      } finally {
        setPending(false);
      }
      return;
    }

    if (!initialIncident) return;
    const parsed = editIncidentSchema.safeParse({
      title,
      description,
      incidentTypeId,
      latitude: rawLat,
      longitude: rawLng,
      locationDescription,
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

    const data = parsed.data;
    const normalizedDesc = data.description.trim() ? data.description.trim() : null;
    const normalizedLoc = data.locationDescription ? data.locationDescription : null;
    const nextLat = Number(data.latitude.toFixed(7));
    const nextLng = Number(data.longitude.toFixed(7));

    setPending(true);
    try {
      await onUpdate(initialIncident.id, {
        version: initialIncident.version,
        title: data.title,
        description: normalizedDesc,
        incidentTypeId: data.incidentTypeId,
        latitude: nextLat,
        longitude: nextLng,
        locationDescription: normalizedLoc,
      });
      onOpenChange(false);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'CONCURRENT_MODIFICATION') {
        setSubmitError(
          'Hồ sơ sự cố vừa được người khác cập nhật. Vui lòng đóng hộp thoại để tải lại phiên bản mới nhất.',
        );
      } else {
        setSubmitError(cause instanceof Error ? cause.message : 'Chưa thể lưu cập nhật sự cố.');
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto pr-1"
      noValidate
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-title`}>Tiêu đề sự cố *</Label>
        <Input
          id={`${formId}-title`}
          value={title}
          disabled={pending}
          onChange={(e) => {
            setTitle(e.target.value);
            if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
          }}
          placeholder="Ví dụ: Phát hiện khói tại hầm để xe B2"
          aria-invalid={Boolean(errors.title)}
        />
        {errors.title && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.title}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-type`}>Loại sự cố *</Label>
        {incidentTypes.length > 0 ? (
          <Select
            value={incidentTypeId}
            onValueChange={(value) => {
              setIncidentTypeId(value);
              if (errors.incidentTypeId)
                setErrors((prev) => ({ ...prev, incidentTypeId: undefined }));
            }}
            disabled={pending}
          >
            <SelectTrigger id={`${formId}-type`} aria-invalid={Boolean(errors.incidentTypeId)}>
              <SelectValue placeholder="Chọn loại sự cố" />
            </SelectTrigger>
            <SelectContent>
              {incidentTypes.map((type) => (
                <SelectItem key={type.id} value={type.id}>
                  {type.name} ({type.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="rounded-md border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
            Chưa tải được danh mục loại sự cố đang hoạt động.
          </p>
        )}
        {errors.incidentTypeId && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.incidentTypeId}
          </p>
        )}
      </div>

      {mode === 'create' && (
        <div className="flex flex-col gap-2">
          <Label>Mức độ ưu tiên *</Label>
          <RadioGroup
            disabled={pending}
            value={priority}
            onValueChange={(val) => setPriority(val as IncidentPriority)}
            aria-label="Mức độ ưu tiên"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {INCIDENT_PRIORITIES.map((item) => (
              <label key={item} className="relative cursor-pointer">
                <RadioGroupItem
                  value={item}
                  id={`${formId}-prio-${item}`}
                  className="peer sr-only"
                />
                <SeverityBadge
                  priority={item}
                  className="w-full peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-data-[state=checked]:outline-2 peer-data-[state=checked]:outline-offset-2 peer-data-[state=checked]:outline-primary"
                />
              </label>
            ))}
          </RadioGroup>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`${formId}-location`}>Mô tả địa điểm / vị trí</Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={locating || pending}
            onClick={() => void handleLocate()}
          >
            <LocateFixed className="size-3.5" aria-hidden="true" />
            {locating ? 'Đang định vị...' : 'Lấy GPS hiện tại'}
          </Button>
        </div>
        <Input
          id={`${formId}-location`}
          value={locationDescription}
          disabled={pending}
          onChange={(e) => {
            setLocationDescription(e.target.value);
            if (errors.locationDescription)
              setErrors((prev) => ({ ...prev, locationDescription: undefined }));
          }}
          placeholder="Ví dụ: Tòa nhà A, cổng số 2"
        />
        {errors.locationDescription && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.locationDescription}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-lat`}>Vĩ độ (Latitude) *</Label>
          <Input
            id={`${formId}-lat`}
            type="number"
            step="any"
            value={latText}
            disabled={pending}
            onChange={(e) => {
              setLatText(e.target.value);
              if (errors.latitude) setErrors((prev) => ({ ...prev, latitude: undefined }));
            }}
            aria-invalid={Boolean(errors.latitude)}
          />
          {errors.latitude && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errors.latitude}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${formId}-lng`}>Kinh độ (Longitude) *</Label>
          <Input
            id={`${formId}-lng`}
            type="number"
            step="any"
            value={lngText}
            disabled={pending}
            onChange={(e) => {
              setLngText(e.target.value);
              if (errors.longitude) setErrors((prev) => ({ ...prev, longitude: undefined }));
            }}
            aria-invalid={Boolean(errors.longitude)}
          />
          {errors.longitude && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errors.longitude}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">
          Bấm hoặc kéo ghim trên bản đồ để chọn tọa độ chính xác:
        </span>
        <LocationPickerMap
          value={mapPoint}
          height={210}
          onChange={(point) => {
            setLatText(String(point.latitude));
            setLngText(String(point.longitude));
            setErrors((prev) => ({ ...prev, latitude: undefined, longitude: undefined }));
          }}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${formId}-desc`}>Mô tả chi tiết</Label>
        <Textarea
          id={`${formId}-desc`}
          rows={3}
          value={description}
          disabled={pending}
          onChange={(e) => {
            setDescription(e.target.value);
            if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
          }}
          placeholder="Diễn biến hiện trường, phạm vi ảnh hưởng..."
        />
        {errors.description && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {errors.description}
          </p>
        )}
      </div>

      {submitError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {submitError}
        </p>
      )}

      <DialogFooter className="pt-1">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          Hủy
        </Button>
        <Button type="submit" disabled={pending || incidentTypes.length === 0}>
          {pending ? 'Đang lưu...' : mode === 'create' ? 'Tạo sự cố' : 'Lưu cập nhật'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function IncidentFormDialog(props: IncidentFormDialogProps) {
  const isCreate = props.mode === 'create';
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-[36rem]">
        <DialogHeader>
          <DialogTitle>
            {isCreate
              ? 'Tạo sự cố trực tiếp'
              : `Chỉnh sửa sự cố ${props.initialIncident?.code ?? ''}`}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? 'Khởi tạo trực tiếp hồ sơ sự cố ở trạng thái NEW kèm mã định danh duy nhất.'
              : 'Cập nhật thông tin phân loại, mô tả và tọa độ hiện trường (đổi mức ưu tiên thực hiện qua nút Đổi ưu tiên riêng).'}
          </DialogDescription>
        </DialogHeader>
        {props.open && (
          <IncidentFormBody
            key={`${props.mode}-${props.initialIncident?.id ?? 'new'}-${props.initialIncident?.version ?? 0}`}
            mode={props.mode}
            initialIncident={props.initialIncident}
            incidentTypes={props.incidentTypes}
            onCreate={props.onCreate}
            onUpdate={props.onUpdate}
            onOpenChange={props.onOpenChange}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
