'use client';

import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import type { GeoPoint, ReportDraft, ReportFormErrors } from '@/types/reports';
import { readReportDraft, saveReportDraft } from '@/services/report-draft.service';
import { locateReporter } from '@/services/geolocation.service';
import { UTH_MAIN_CAMPUS } from '@/lib/locations';
import { validateReportDraft } from '../validation';

export function useReportForm(initialUrgency?: string) {
  const [values, setValues] = useState<ReportDraft>({
    title: '',
    description: '',
    category: '',
    priority: initialUrgency === 'CRITICAL' ? 'CRITICAL' : 'LOW',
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
      setValues(draft);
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
  function confirmPreview() {
    setReviewOpen(false);
    setResult(
      'Thông tin đã sẵn sàng. Báo cáo chưa được gửi đến SOC vì giao diện chưa kết nối API.',
    );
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
    confirmPreview,
    result,
  };
}
