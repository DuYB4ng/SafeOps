'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { GeoPoint, ReportDraft, ReportFormErrors } from '@/types/reports';
import type { ImageAttachment } from '@/types/uploads';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/query-keys';
import { ApiError } from '@/services/api-client';
import {
  clearReportDraft,
  readReportDraft,
  saveReportDraft,
} from '@/services/report-draft.service';
import { locateReporter } from '@/services/geolocation.service';
import { reportApi } from '../api';
import { UTH_MAIN_CAMPUS } from '@/lib/locations';
import { validateReportDraft } from '../validation';

export function useReportForm(initialUrgency?: string) {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const uploaded = useRef(new Map<string, string>());
  const types = useQuery({
    queryKey: queryKeys.incidentTypes.list({ reporter: user?.id }),
    queryFn: ({ signal }) => reportApi.types(signal),
    enabled: Boolean(user),
  });
  const [values, setValues] = useState<ReportDraft>({
    title: '',
    description: '',
    category: '',
    priority: initialUrgency === 'CRITICAL' ? 'CRITICAL' : null,
    building: UTH_MAIN_CAMPUS.id,
    location: '',
    latitude: UTH_MAIN_CAMPUS.latitude,
    longitude: UTH_MAIN_CAMPUS.longitude,
  });
  const [errors, setErrors] = useState<ReportFormErrors>({});
  const [reviewOpen, setReviewOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState(
    'Vị trí mặc định: UTH — số 2 Võ Oanh. Bấm bản đồ hoặc kéo ghim để chọn đúng nơi xảy ra sự cố.',
  );
  const [gpsState, setGpsState] = useState<'idle' | 'locating' | 'success' | 'error'>('idle');
  const [result, setResult] = useState('');
  const submission = useMutation({
    mutationFn: async (images: readonly ImageAttachment[]) => {
      const category = types.data?.find((type) => type.code === values.category);
      if (values.category && !category) throw new Error('Vui lòng chọn lại loại sự cố.');
      const ids: string[] = [];
      for (const image of images) {
        const id = uploaded.current.get(image.id) ?? (await reportApi.upload(image.file));
        uploaded.current.set(image.id, id);
        ids.push(id);
      }
      return reportApi.create(values, ids, category?.id);
    },
    onSuccess: (report) => {
      setReviewOpen(false);
      uploaded.current.clear();
      try {
        clearReportDraft();
      } catch {
        /* Storage can be disabled. */
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success('Đã gửi báo cáo đến SOC.');
      router.push(`/${report.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.statusCode === 409) uploaded.current.clear();
      setResult(
        error instanceof ApiError && error.statusCode === 429
          ? 'Bạn đã gửi quá nhiều báo cáo. Vui lòng thử lại sau.'
          : error.message,
      );
    },
  });

  function update<K extends keyof ReportDraft>(field: K, value: ReportDraft[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setResult('');
  }
  function selectBuilding(id: string, point?: GeoPoint) {
    if (!['uth', 'custom'].includes(id)) return;
    setValues((current) => ({
      ...current,
      building: id,
      latitude: point?.latitude ?? (id === 'uth' ? UTH_MAIN_CAMPUS.latitude : current.latitude),
      longitude: point?.longitude ?? (id === 'uth' ? UTH_MAIN_CAMPUS.longitude : current.longitude),
    }));
    setGpsMessage(
      id === 'uth'
        ? 'Đã chọn cơ sở chính UTH — số 2 Võ Oanh.'
        : 'Đã chọn vị trí trên bản đồ. Hãy bổ sung địa chỉ hoặc vị trí chi tiết.',
    );
    setGpsState('idle');
    setResult('');
  }
  async function locate() {
    setLocating(true);
    setGpsState('locating');
    setGpsMessage('Đang yêu cầu vị trí từ trình duyệt...');
    try {
      const point = await locateReporter();
      setValues((current) => ({ ...current, ...point, building: 'custom' }));
      setGpsMessage('Đã lấy tọa độ GPS của thiết bị và cập nhật ghim trên bản đồ.');
      setGpsState('success');
    } catch (cause) {
      setGpsMessage(cause instanceof Error ? cause.message : 'Chưa lấy được vị trí.');
      setGpsState('error');
    } finally {
      setLocating(false);
    }
  }
  function saveDraft() {
    try {
      saveReportDraft(values);
      toast.success('Đã lưu nháp trong phiên trình duyệt', {
        description: 'Bản nháp không lưu tệp ảnh và chưa gửi đến SOC.',
      });
    } catch {
      toast.error('Trình duyệt chưa cho phép lưu nháp.');
    }
  }
  function restoreDraft() {
    try {
      const draft = readReportDraft();
      if (!draft) {
        toast.info('Chưa có bản nháp hợp lệ trong phiên này.');
        return;
      }
      setValues({
        ...draft,
        building: draft.building === UTH_MAIN_CAMPUS.id ? UTH_MAIN_CAMPUS.id : 'custom',
      });
      setGpsState('idle');
      setGpsMessage('Đã khôi phục tọa độ từ bản nháp. Bấm định vị để cập nhật GPS.');
      setErrors({});
      setResult('');
      toast.info('Đã khôi phục nội dung nháp', {
        description: 'Vui lòng chọn lại ảnh minh chứng nếu cần.',
      });
    } catch {
      toast.error('Không thể đọc bản nháp. Bạn vẫn có thể nhập báo cáo mới.');
    }
  }
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validateReportDraft(values);
    setErrors(nextErrors);
    setResult('');
    const firstField = (['title', 'description', 'location'] as const).find(
      (key) => nextErrors[key],
    );
    if (firstField) {
      event.currentTarget.querySelector<HTMLElement>(`[name="${firstField}"]`)?.focus();
      return;
    }
    setReviewOpen(true);
  }
  return {
    values,
    errors,
    update,
    selectBuilding,
    locate,
    locating,
    gpsMessage,
    gpsState,
    saveDraft,
    restoreDraft,
    handleSubmit,
    reviewOpen,
    setReviewOpen,
    types,
    submission,
    result,
  };
}
