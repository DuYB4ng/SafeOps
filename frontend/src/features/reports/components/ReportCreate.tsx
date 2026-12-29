'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  ChevronRight,
  FileText,
  Info,
  LocateFixed,
  MapPin,
  Save,
  Send,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { EvidenceUploader } from '@/components/common/EvidenceUploader';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { useImageAttachments } from '@/hooks/useImageAttachments';
import type { IncidentPriority } from '@/types/enums';
import { useReportForm } from '../hooks/useReportForm';
import { ReporterContactReminder } from './ReporterContactReminder';

const priorities: readonly { value: IncidentPriority; label: string }[] = [
  { value: 'LOW', label: 'Bình thường' },
  { value: 'MEDIUM', label: 'Cần chú ý' },
  { value: 'HIGH', label: 'Khẩn cấp' },
  { value: 'CRITICAL', label: 'Nguy cấp' },
];

export function ReportCreate({ initialUrgency }: { initialUrgency?: string }) {
  const form = useReportForm(initialUrgency);
  const attachments = useImageAttachments();
  const [addressComposing, setAddressComposing] = useState(false);
  const critical = form.values.priority === 'CRITICAL';
  const selected = form.values.locationSelected !== false;
  const buildingName = selected ? 'Vị trí đã chọn' : 'Chưa chọn vị trí';
  return (
    <div className="reporter-create">
      <div className="reporter-friendly-guide">
        <Info size={15} />
        <p>
          <strong>Hướng dẫn gửi phản ánh:</strong> Mô tả rõ sự việc, chọn vị trí và bổ sung ảnh khi
          bạn ở nơi an toàn.
        </p>
      </div>
      <nav className="reporter-breadcrumb" aria-label="Đường dẫn">
        <Link href="/" className="safeops-back-control">
          <ArrowLeft aria-hidden="true" />
          Báo cáo của tôi
        </Link>
        <ChevronRight size={12} />
        <span>Tạo báo cáo</span>
      </nav>
      <div className="reporter-page-title">
        <div>
          <h1>Tạo Phản Ánh Sự Cố</h1>
          <p>Thông tin của bạn giúp Ban Quản lý tiếp nhận và hỗ trợ đúng khu vực.</p>
        </div>
        <div className="reporter-page-context">
          <span>
            <Building2 size={13} />
            {buildingName}
          </span>
          <Button type="button" variant="outline" onClick={form.restoreDraft}>
            <Save size={13} />
            Khôi phục nháp
          </Button>
        </div>
      </div>
      <ReporterContactReminder inline />
      <form onSubmit={form.handleSubmit} noValidate>
        <div className="reporter-form-columns">
          <div className="reporter-column-stack">
            <section className="reporter-panel">
              <h2>
                <span className="reporter-step">1</span>Thông tin phản ánh cơ bản
                <small className="reporter-required-note">* Trường thông tin bắt buộc</small>
              </h2>
              <div className="reporter-field">
                <Label htmlFor="report-title">
                  Tiêu đề sự cố <span>*</span>
                </Label>
                <div className="reporter-icon-input">
                  <FileText size={16} />
                  <Input
                    id="report-title"
                    name="title"
                    value={form.values.title}
                    onChange={(event) => form.update('title', event.target.value)}
                    maxLength={200}
                    required
                    placeholder="Ví dụ: Phát hiện khói tại hộp kỹ thuật tầng 12"
                    aria-invalid={Boolean(form.errors.title)}
                    aria-describedby={form.errors.title ? 'report-title-error' : undefined}
                  />
                </div>
                {form.errors.title && (
                  <p className="reporter-form-error" id="report-title-error">
                    {form.errors.title}
                  </p>
                )}
              </div>
              <div className="reporter-field">
                <Label htmlFor="report-category">
                  Danh mục phản ánh <small>(nếu biết)</small>
                </Label>
                <Select
                  value={form.values.category || 'UNSURE'}
                  onValueChange={(value) =>
                    form.update('category', value === 'UNSURE' ? '' : value)
                  }
                >
                  <SelectTrigger id="report-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNSURE">Chưa xác định loại sự cố</SelectItem>
                    {form.types.data?.map((item) => (
                      <SelectItem value={item.code} key={item.code}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {form.types.isError && (
                  <p role="status">
                    Chưa tải được danh mục. Bạn có thể gửi báo cáo khi chưa chọn loại.
                  </p>
                )}
              </div>
              <fieldset className="reporter-priority-field">
                <legend>
                  Mức độ bạn cần hỗ trợ <small>· Đề xuất ban đầu</small>
                </legend>
                <div>
                  {priorities.map((item) => (
                    <label key={item.value}>
                      <input
                        type="radio"
                        name="suggested-priority"
                        value={item.value}
                        checked={form.values.priority === item.value}
                        onChange={() => form.update('priority', item.value)}
                        className="sr-only"
                      />
                      <SeverityBadge priority={item.value} />
                      <small>{item.label}</small>
                    </label>
                  ))}
                </div>
                <p>Trực ban sẽ xác minh và phân loại mức độ chính thức.</p>
              </fieldset>
              {critical && (
                <div className="reporter-critical-note">
                  <AlertTriangle size={18} />
                  <p>
                    <strong>Bạn đang chọn mức hỗ trợ nguy cấp.</strong> Ưu tiên ở vị trí an toàn.
                    Giao diện này chưa phát cảnh báo đến lực lượng.
                  </p>
                </div>
              )}
              <div className="reporter-field">
                <Label htmlFor="report-description">
                  Chi tiết sự cố / Ghi chú cho Ban Quản lý <span>*</span>
                </Label>
                <Textarea
                  id="report-description"
                  name="description"
                  value={form.values.description}
                  onChange={(event) => form.update('description', event.target.value)}
                  maxLength={3000}
                  required
                  placeholder="Sự việc xảy ra khi nào? Bạn quan sát thấy điều gì? Khu vực nào đang bị ảnh hưởng?"
                  aria-invalid={Boolean(form.errors.description)}
                  aria-describedby={
                    form.errors.description ? 'report-description-error' : undefined
                  }
                />
                <small className="reporter-character-count">
                  {form.values.description.length}/3000 ký tự
                </small>
                {form.errors.description && (
                  <p id="report-description-error" className="reporter-form-error">
                    {form.errors.description}
                  </p>
                )}
              </div>
            </section>
            <section className="reporter-panel reporter-evidence-panel" id="evidence">
              <h2>
                <span className="reporter-step">2</span>Hình ảnh minh chứng
                <Camera size={17} />
              </h2>
              <EvidenceUploader
                images={attachments.images}
                error={attachments.error}
                onFiles={attachments.addFiles}
                onRemove={attachments.removeImage}
              />
            </section>
          </div>
          <section className="reporter-panel reporter-location-panel" id="location">
            <h2>
              <span className="reporter-step">3</span>Vị trí xảy ra
              <MapPin size={17} />
            </h2>
            <Button
              type="button"
              className="reporter-gps-button"
              onClick={form.locate}
              disabled={form.locating}
            >
              <LocateFixed size={17} />
              {form.locating ? 'Đang lấy vị trí...' : 'Lấy vị trí hiện tại của tôi'}
            </Button>
            <p className="reporter-gps-message" data-state={form.gpsState} role="status">
              {form.gpsMessage}
            </p>
            <div className="reporter-building-fields">
              <h3>
                <Building2 size={14} />
                Chi tiết vị trí sự cố
              </h3>
              <div className="reporter-field">
                <Label htmlFor="report-address">Địa chỉ đường / khu vực</Label>
                <Input
                  id="report-address"
                  aria-describedby="report-address-status"
                  aria-busy={form.addressResolving || form.forwardState.status === 'searching'}
                  value={form.values.address ?? ''}
                  maxLength={200}
                  onCompositionStart={() => setAddressComposing(true)}
                  onCompositionEnd={(event) => {
                    setAddressComposing(false);
                    form.update('address', event.currentTarget.value, { composing: false });
                  }}
                  onChange={(event) =>
                    form.update('address', event.target.value, { composing: addressComposing })
                  }
                  onBlur={() => form.flushAddressSearch()}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      form.flushAddressSearch();
                    }
                  }}
                  placeholder="Nhập địa chỉ (VD: 217 Hồng Bàng, TP. Hồ Chí Minh) để bản đồ tự tìm tới nơi"
                />
                <div id="report-address-status" className="space-y-2 text-xs" aria-live="polite">
                  {form.lookupPoint !== null ? (
                    <>
                      {form.addressResolving ? (
                        <p role="status">Đang tìm địa chỉ gần vị trí đã chọn…</p>
                      ) : form.addressLookup.isError ? (
                        <div>
                          <p>
                            Chưa tra được địa chỉ. Tọa độ vẫn được giữ, bạn có thể nhập địa chỉ.
                          </p>
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={() => void form.addressLookup.refetch()}
                          >
                            Thử tra lại địa chỉ
                          </Button>
                        </div>
                      ) : form.addressLookup.isSuccess && !form.addressLookup.data.length ? (
                        <p>Chưa tìm thấy địa chỉ gần đây. Vui lòng nhập địa chỉ đường / khu vực.</p>
                      ) : form.addressLookup.data?.length ? (
                        <>
                          <p>Địa chỉ gần đúng từ bản đồ. Kiểm tra hoặc sửa lại trước khi gửi.</p>
                          {form.addressLookup.data.length > 1 && (
                            <div className="grid gap-1" aria-label="Gợi ý địa chỉ gần vị trí">
                              {form.addressLookup.data.slice(1).map((place) => (
                                <button
                                  key={place.id}
                                  type="button"
                                  className="rounded-md border border-border bg-card px-2 py-2 text-left hover:bg-accent"
                                  onClick={() => form.chooseReverseSuggestion(place.label)}
                                >
                                  {place.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <p>
                          Nhập địa chỉ để bản đồ tự tìm tới nơi, hoặc bấm lấy vị trí hiện tại theo
                          GPS.
                        </p>
                      )}
                      {form.addressLookup.data?.length ? (
                        <p className="text-muted-foreground">Địa chỉ: Photon / © OpenStreetMap</p>
                      ) : null}
                    </>
                  ) : form.forwardState.status === 'searching' ? (
                    <p role="status">Đang tự tìm vị trí trên bản đồ theo địa chỉ bạn nhập…</p>
                  ) : form.forwardState.status === 'matched' ? (
                    <>
                      <p
                        className="font-medium text-emerald-700 dark:text-emerald-400"
                        data-testid="reporter-auto-geocoded-label"
                      >
                        Đã tự động đặt ghim tại: {form.forwardState.matchedLabel}
                      </p>
                      {form.forwardState.alternatives.length > 0 && (
                        <div className="grid gap-1" aria-label="Địa điểm lân cận khác (tùy chọn)">
                          <span className="text-[11px] text-muted-foreground">
                            Hoặc đổi sang vị trí khớp gần đó nếu cần:
                          </span>
                          {form.forwardState.alternatives.map((place) => (
                            <button
                              key={place.id}
                              type="button"
                              className="rounded-md border border-border bg-card px-2 py-2 text-left hover:bg-accent"
                              onClick={() => form.chooseForwardAlternative(place)}
                            >
                              {place.label}
                            </button>
                          ))}
                        </div>
                      )}
                      <p className="text-muted-foreground">Địa chỉ: Photon / © OpenStreetMap</p>
                    </>
                  ) : form.forwardState.status === 'not_found' ? (
                    <p>
                      Chưa tự tìm thấy tọa độ khớp địa chỉ này. Hãy ghi rõ thêm tên đường/quận hoặc
                      bấm Lấy vị trí hiện tại của tôi.
                    </p>
                  ) : form.forwardState.status === 'error' ? (
                    <div>
                      <p>
                        Tạm thời chưa tự tra được vị trí từ địa chỉ. Hãy thử lại hoặc bấm Lấy vị trí
                        hiện tại của tôi.
                      </p>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={() => form.retryAddressSearch()}
                      >
                        Thử tìm lại vị trí
                      </Button>
                    </div>
                  ) : (
                    <p>
                      Nhập địa chỉ để bản đồ tự tìm tới nơi, hoặc bấm Lấy vị trí hiện tại của tôi để
                      điền theo GPS.
                    </p>
                  )}
                </div>
              </div>
              <div className="reporter-field">
                <Label htmlFor="report-location">
                  Tầng / Vị trí chi tiết <span>*</span>
                </Label>
                <div className="reporter-icon-input">
                  <Building2 size={15} />
                  <Input
                    id="report-location"
                    name="location"
                    value={form.values.location}
                    onChange={(event) => form.update('location', event.target.value)}
                    maxLength={300}
                    required
                    placeholder="Ví dụ: Tầng 12, gần cửa thang bộ số 2"
                    aria-invalid={Boolean(form.errors.location)}
                    aria-describedby={form.errors.location ? 'report-location-error' : undefined}
                  />
                </div>
                {form.errors.location && (
                  <p className="reporter-form-error" id="report-location-error">
                    {form.errors.location}
                  </p>
                )}
              </div>
            </div>
            <div className="reporter-location-map">
              <LocationPickerMap
                value={selected ? form.values : null}
                zoom={selected ? 17 : 13}
                height={320}
                onChange={form.selectLocation}
              />
              <p className="reporter-map-coordinates" aria-live="polite">
                <LocateFixed size={12} />
                {selected
                  ? `${form.values.latitude.toFixed(5)}, ${form.values.longitude.toFixed(5)}`
                  : 'Chưa chọn vị trí sự cố'}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={!selected && !form.locating}
              onClick={() => form.selectLocation(null)}
            >
              <MapPin size={15} />
              Xóa vị trí đã chọn
            </Button>
            <div className="reporter-reassurance">
              <ShieldCheck size={28} />
              <div>
                <strong>Xác nhận đúng vị trí sự cố</strong>
                <p>
                  Vị trí chi tiết giúp đội phụ trách tiếp cận nhanh hơn. Thời gian hỗ trợ sẽ được
                  Ban Quản lý cập nhật sau khi tiếp nhận.
                </p>
              </div>
            </div>
          </section>
        </div>
        <div className="reporter-action-dock">
          <Link href="/" className="safeops-back-control">
            <ArrowLeft aria-hidden="true" /> Quay lại
          </Link>
          <div>
            <Button type="button" variant="outline" onClick={form.saveDraft}>
              <Save size={15} />
              Lưu nháp
            </Button>
            <Button
              type="submit"
              disabled={form.addressResolving}
              className={critical ? 'reporter-submit-critical' : ''}
            >
              {critical ? <Siren size={17} /> : <Send size={16} />}
              {critical ? 'Kiểm tra phản ánh khẩn cấp' : 'Kiểm tra & gửi phản ánh'}
            </Button>
          </div>
        </div>
      </form>
      <Dialog
        open={form.reviewOpen}
        onOpenChange={(open) => {
          if (!form.submission.isPending) form.setReviewOpen(open);
        }}
      >
        <DialogContent className="reporter-review-dialog max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Kiểm tra thông tin phản ánh</DialogTitle>
            <DialogDescription>
              Kiểm tra thông tin và ảnh đính kèm trước khi gửi đến SOC.
            </DialogDescription>
          </DialogHeader>
          <div className="reporter-review">
            <h3>{form.values.title}</h3>
            {form.values.priority && <SeverityBadge priority={form.values.priority} />}
            <p>{form.values.description}</p>
            <dl>
              <dt>Vị trí</dt>
              <dd>
                {buildingName} · {form.values.location}
              </dd>
              <dt>Tọa độ</dt>
              <dd>
                {form.values.latitude.toFixed(5)}, {form.values.longitude.toFixed(5)}
              </dd>
              <dt>Địa chỉ</dt>
              <dd>{form.values.address?.trim() || 'Chưa bổ sung địa chỉ đường / khu vực'}</dd>
              <dt>Ảnh đính kèm</dt>
              <dd>
                {attachments.images.length
                  ? `${attachments.images.length} ảnh minh chứng`
                  : 'Không có ảnh đính kèm'}
              </dd>
            </dl>
            {attachments.images.length > 0 && (
              <div className="grid grid-cols-2 gap-3" aria-label="Ảnh xem trước khi gửi">
                {attachments.images.map((image) => (
                  <figure key={image.id} className="min-w-0 space-y-1">
                    <Image
                      src={image.url}
                      alt={image.file.name}
                      width={200}
                      height={140}
                      unoptimized
                      className="h-28 w-full rounded-lg border object-cover"
                    />
                    <figcaption className="truncate text-xs text-muted-foreground">
                      {image.file.name}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground" role="status">
              {form.submission.isPending
                ? form.uploadProgress && form.uploadProgress.completed < form.uploadProgress.total
                  ? `Đang tải ảnh ${form.uploadProgress.completed + 1}/${form.uploadProgress.total}…`
                  : 'Đang gửi thông tin báo cáo…'
                : attachments.images.length > 0
                  ? 'Ảnh sẽ được tải lên và đính kèm khi bạn bấm Gửi báo cáo.'
                  : 'Kiểm tra thông tin trước khi gửi báo cáo.'}
            </p>
          </div>
          {form.result && (
            <p className="reporter-form-error" role="alert">
              {form.result}
            </p>
          )}
          <Button
            disabled={form.submission.isPending}
            onClick={() => form.submission.mutate(attachments.images)}
          >
            {form.submission.isPending ? 'Đang gửi…' : 'Gửi báo cáo'}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
