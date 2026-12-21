'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, MapPin, PhoneIncoming, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import type { GeoPoint } from '@/types/geo';
import { previewHref } from './OperatorWorkspace';
import { OpField, OpHeading, OpSelect } from './OperatorControls';
import { showPreviewResult } from './OperatorDialogs';

export function OperatorForms({ manual }: { manual: boolean }) {
  const [point, setPoint] = useState<GeoPoint | null>(null);
  const [type, setType] = useState('NONE');
  const [priority, setPriority] = useState('NONE');
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const back = manual ? '/alerts' : '/incidents';
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const confirm = !manual || button?.value === 'confirm';
    if (!point || (confirm && (type === 'NONE' || priority === 'NONE'))) {
      setError(
        !point
          ? 'Vui lòng chọn vị trí trên bản đồ.'
          : 'Vui lòng chọn loại sự cố và mức ưu tiên trước khi xác nhận.',
      );
      return;
    }
    setError('');
    setConfirmed(true);
    showPreviewResult(manual ? 'Ghi nhận cuộc gọi' : 'Tạo sự cố');
  }
  return (
    <>
      <Link className="op-back-link safeops-back-control" href={previewHref(back)}>
        <ArrowLeft size={16} />
        Quay lại {manual ? 'Hàng đợi cảnh báo' : 'Danh sách sự cố'}
      </Link>
      <OpHeading
        title={manual ? 'Ghi nhận cuộc gọi & Nhập cảnh báo' : 'Khởi tạo hồ sơ sự cố trực tiếp'}
        description={
          manual
            ? 'Ghi nhận đầy đủ nội dung tiếp nhận, địa điểm và thông tin đối chiếu.'
            : 'Khởi tạo tình huống phát sinh ngoài hàng đợi cảnh báo.'
        }
      />
      {error && (
        <div className="op-action-warning" role="alert">
          <AlertCircle size={18} />
          {error}
        </div>
      )}
      {confirmed && (
        <div className="op-inline-result" role="status">
          Nội dung hợp lệ trong bản xem thử. Chưa lưu hoặc xác nhận sự cố trên hệ thống.
        </div>
      )}
      <div className="op-split op-form-split">
        <form className="op-card" onSubmit={submit}>
          <div className="op-card-body op-form-sections">
            <section>
              <h2>1. {manual ? 'Nội dung cuộc gọi' : 'Thông tin sự cố'}</h2>
              <OpField id="op-form-title" label={manual ? 'Tóm tắt sự việc *' : 'Tiêu đề sự cố *'}>
                <Input
                  id="op-form-title"
                  name="title"
                  required
                  maxLength={200}
                  placeholder="Có mùi khét và tia lửa điện tại hành lang tầng 2"
                />
              </OpField>
              <OpField id="op-form-description" label="Diễn biến chi tiết *">
                <Textarea
                  id="op-form-description"
                  name="description"
                  required
                  rows={4}
                  placeholder="Mô tả tình huống, dấu hiệu và diễn biến tại hiện trường…"
                />
              </OpField>
            </section>
            <section>
              <h2>2. Địa điểm</h2>
              <div className="op-two-fields">
                <OpField id="op-form-location" label="Tòa nhà / Khu vực *">
                  <Input
                    id="op-form-location"
                    name="location"
                    required
                    placeholder="Tòa nhà B — Khu Đông"
                  />
                </OpField>
                <OpField id="op-form-floor" label="Tầng / Điểm mốc">
                  <Input
                    id="op-form-floor"
                    name="floor"
                    placeholder="Tầng 2, cạnh cầu thang bộ B2"
                  />
                </OpField>
              </div>
            </section>
            <section>
              <h2>3. Phân loại & Ưu tiên</h2>
              <div className="op-two-fields">
                <OpField id="op-form-type" label="Loại sự cố">
                  <OpSelect
                    id="op-form-type"
                    label="Loại sự cố"
                    value={type}
                    onChange={setType}
                    options={[
                      { value: 'NONE', label: 'Chọn loại sự cố' },
                      'Sự cố hạ tầng',
                      'Hỏa hoạn',
                      'Y tế',
                      'An ninh',
                      'Khác',
                    ]}
                  />
                </OpField>
                <OpField id="op-form-priority" label="Mức độ ưu tiên">
                  <OpSelect
                    id="op-form-priority"
                    label="Mức độ ưu tiên"
                    value={priority}
                    onChange={setPriority}
                    options={[
                      { value: 'NONE', label: 'Chọn mức ưu tiên' },
                      'CRITICAL',
                      'HIGH',
                      'MEDIUM',
                      'LOW',
                    ]}
                  />
                </OpField>
              </div>
              <p className="op-muted">Bắt buộc đủ phân loại, ưu tiên và tọa độ khi xác nhận.</p>
            </section>
            {manual && (
              <section>
                <h2>4. Thông tin liên hệ</h2>
                <div className="op-two-fields">
                  <OpField id="op-caller-name" label="Tên người gọi">
                    <Input
                      id="op-caller-name"
                      autoComplete="off"
                      placeholder="Tên người cung cấp thông tin"
                    />
                  </OpField>
                  <OpField id="op-caller-phone" label="Số điện thoại liên hệ">
                    <Input
                      id="op-caller-phone"
                      type="tel"
                      autoComplete="off"
                      maxLength={20}
                      placeholder="Nhập số liên hệ nếu có"
                    />
                  </OpField>
                </div>
                <p className="op-muted">Bản xem thử không lưu thông tin liên hệ.</p>
              </section>
            )}
          </div>
          <div className="op-card-footer">
            <Button variant="outline" asChild>
              <Link href={previewHref(back)}>Hủy bỏ</Link>
            </Button>
            <div className="op-actions">
              {manual && (
                <Button type="submit" name="intent" value="save" variant="outline">
                  Lưu cảnh báo
                </Button>
              )}
              <Button type="submit" name="intent" value="confirm">
                {manual ? <PhoneIncoming size={16} /> : <MapPin size={16} />}
                {manual ? 'Lưu & xác nhận' : 'Tạo sự cố'}
              </Button>
            </div>
          </div>
        </form>
        <aside className="op-card op-map-aside">
          <div className="op-card-heading">
            <h2>Bản đồ chọn vị trí</h2>
            <p>Bấm trên bản đồ hoặc kéo ghim để xác định hiện trường.</p>
          </div>
          <div className="op-card-body">
            <LocationPickerMap value={point} onChange={setPoint} height={360} />
            <div className="op-location-readout">
              <MapPin size={17} />
              <div>
                <strong>Tọa độ ghim hiện tại</strong>
                <p>
                  {point
                    ? `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}`
                    : 'Chưa chọn tọa độ chính xác'}
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
