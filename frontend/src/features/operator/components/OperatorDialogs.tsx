'use client';

import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Flag, Image as ImageIcon } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { OpField, OpSelect } from './OperatorControls';
import type { OperatorIncident, OperatorUnit } from '@/types/operator';

export type OperatorDialogAction =
  | 'dismiss'
  | 'merge'
  | 'confirm'
  | 'cancel'
  | 'close'
  | 'recall'
  | 'priority'
  | 'edit'
  | 'unit'
  | 'shift'
  | 'location';
const labels: Record<OperatorDialogAction, string> = {
  dismiss: 'Loại bỏ cảnh báo',
  merge: 'Gộp cảnh báo',
  confirm: 'Xác nhận cảnh báo',
  cancel: 'Hủy sự cố',
  close: 'Đóng sự cố',
  recall: 'Thu hồi lệnh điều phối',
  priority: 'Đổi mức độ ưu tiên',
  edit: 'Chỉnh sửa sự cố',
  unit: 'Thông tin lực lượng',
  shift: 'Cập nhật ca trực',
  location: 'Cập nhật vị trí lực lượng',
};

export function showPreviewResult(action: string) {
  toast.info(`${action} · Bản xem thử`, {
    description: 'Đã kiểm tra nội dung nhập. Chưa gửi yêu cầu hoặc thay đổi dữ liệu trên hệ thống.',
  });
}

export function OperatorDialogs({
  action,
  context,
  onClose,
  incident,
  unit,
}: {
  action: OperatorDialogAction | null;
  context: string;
  onClose: () => void;
  incident?: OperatorIncident;
  unit?: OperatorUnit;
}) {
  return (
    <Dialog
      open={action !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="operator-dialog">
        <DialogHeader>
          <DialogTitle>{action ? labels[action] : 'Thao tác sự cố'}</DialogTitle>
          <DialogDescription>{context} · Dữ liệu minh họa</DialogDescription>
        </DialogHeader>
        {action && (
          <ActionForm
            key={`${action}-${context}`}
            action={action}
            onClose={onClose}
            incident={incident}
            unit={unit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ActionForm({
  action,
  onClose,
  incident,
  unit,
}: {
  action: OperatorDialogAction;
  onClose: () => void;
  incident?: OperatorIncident;
  unit?: OperatorUnit;
}) {
  const [reason, setReason] = useState('');
  const [priority, setPriority] = useState<string>(
    action === 'unit' ? (unit?.type ?? 'TECHNICAL') : (incident?.priority ?? 'HIGH'),
  );
  const [shift, setShift] = useState(unit?.status === 'OFFLINE' ? 'OFFLINE' : 'AVAILABLE');
  const [target, setTarget] = useState('demo-8920');
  const [incidentType, setIncidentType] = useState(incident?.type ?? 'Khác');
  const [error, setError] = useState('');
  const needsReason = ['dismiss', 'cancel', 'recall', 'priority', 'close'].includes(action);
  const isDanger = ['cancel', 'dismiss', 'recall'].includes(action);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (needsReason && !reason.trim()) {
      setError(
        action === 'close' ? 'Vui lòng nhập kết quả xử lý.' : 'Vui lòng nhập lý do thực hiện.',
      );
      return;
    }
    showPreviewResult(labels[action]);
    onClose();
  }
  return (
    <form className="op-dialog-form" onSubmit={submit}>
      {action === 'cancel' && (
        <div className="op-action-warning">
          <AlertTriangle size={18} />
          <p>
            Hủy sự cố sẽ thu hồi các lệnh đang hoạt động. Kiểm tra đơn vị liên quan trước khi xác
            nhận.
          </p>
        </div>
      )}
      {action === 'recall' && (
        <div className="op-action-warning">
          <AlertTriangle size={18} />
          <p>
            Chỉ thu hồi lệnh đang chọn. Sự cố vẫn được theo dõi để điều phối tiếp theo dữ liệu hệ
            thống.
          </p>
        </div>
      )}
      {action === 'priority' && (
        <OpField id="action-priority" label="Mức ưu tiên mới">
          <p className="op-muted">Ưu tiên hiện tại: {incident?.priority ?? '—'}</p>
          <OpSelect
            id="action-priority"
            label="Mức ưu tiên mới"
            value={priority}
            onChange={setPriority}
            options={['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']}
          />
        </OpField>
      )}
      {action === 'merge' && (
        <OpField id="action-target" label="Sự cố đang mở">
          <OpSelect
            id="action-target"
            label="Sự cố đích"
            value={target}
            onChange={setTarget}
            options={[
              { value: 'demo-8920', label: 'INC-20261210-8920 · Báo khói gần phòng kỹ thuật' },
              { value: 'demo-8921', label: 'INC-20261210-8921 · Rò rỉ đường ống' },
            ]}
          />
          <p className="op-muted">Chỉ gộp cảnh báo vào sự cố đang mở; không gộp hai sự cố.</p>
        </OpField>
      )}
      {action === 'edit' && (
        <>
          <OpField label="Loại sự cố" id="edit-type">
            <OpSelect
              id="edit-type"
              label="Loại sự cố chỉnh sửa"
              value={incidentType}
              onChange={setIncidentType}
              options={['Hỏa hoạn', 'Sự cố hạ tầng', 'An ninh', 'Y tế', 'Khác']}
            />
          </OpField>
          <OpField label="Tiêu đề" id="edit-title">
            <Input id="edit-title" required maxLength={200} defaultValue={incident?.title} />
          </OpField>
          <OpField label="Mô tả hiện trường" id="edit-description">
            <Textarea id="edit-description" required defaultValue={incident?.description} />
          </OpField>
          <OpField label="Địa điểm" id="edit-location">
            <Input id="edit-location" required defaultValue={incident?.location} />
          </OpField>
          <div className="op-two-fields">
            <OpField label="Vĩ độ" id="edit-lat">
              <Input
                id="edit-lat"
                type="number"
                min={-90}
                max={90}
                step="any"
                required
                defaultValue={incident?.latitude}
              />
            </OpField>
            <OpField label="Kinh độ" id="edit-lng">
              <Input
                id="edit-lng"
                type="number"
                min={-180}
                max={180}
                step="any"
                required
                defaultValue={incident?.longitude}
              />
            </OpField>
          </div>
        </>
      )}
      {action === 'unit' && (
        <>
          <OpField label="Tên lực lượng" id="unit-name">
            <Input
              id="unit-name"
              placeholder="Nhập tên đơn vị"
              defaultValue={unit?.name}
              required
            />
          </OpField>
          <OpField label="Chuyên môn" id="unit-type">
            <OpSelect
              id="unit-type"
              label="Chuyên môn"
              value={priority}
              onChange={setPriority}
              options={['TECHNICAL', 'SECURITY', 'FIRE_FIGHTING', 'MEDICAL']}
            />
          </OpField>
          <OpField label="Khu vực phụ trách" id="unit-area">
            <Input
              id="unit-area"
              required
              placeholder="Tòa nhà / khu vực"
              defaultValue={unit?.area}
            />
          </OpField>
        </>
      )}
      {action === 'shift' && (
        <OpField label="Trạng thái ca trực" id="unit-shift">
          <OpSelect
            id="unit-shift"
            label="Trạng thái ca trực"
            value={shift}
            onChange={setShift}
            options={[
              { value: 'AVAILABLE', label: 'AVAILABLE — Sẵn sàng' },
              { value: 'OFFLINE', label: 'OFFLINE — Ngoài ca' },
            ]}
          />
          <p className="op-muted">Đơn vị đang có lệnh hoạt động không được chuyển ngoài ca.</p>
        </OpField>
      )}
      {action === 'location' && (
        <div className="op-two-fields">
          <OpField label="Vĩ độ" id="unit-lat">
            <Input
              id="unit-lat"
              type="number"
              step="any"
              min={-90}
              max={90}
              required
              defaultValue={unit?.latitude}
            />
          </OpField>
          <OpField label="Kinh độ" id="unit-lng">
            <Input
              id="unit-lng"
              type="number"
              step="any"
              min={-180}
              max={180}
              required
              defaultValue={unit?.longitude}
            />
          </OpField>
        </div>
      )}
      {action === 'confirm' && (
        <p>Thông tin phân loại, mức ưu tiên và vị trí sẽ được dùng để xác nhận cảnh báo.</p>
      )}
      {needsReason && (
        <OpField
          id="action-reason"
          label={action === 'close' ? 'Kết quả xử lý (bắt buộc)' : 'Lý do thực hiện (bắt buộc)'}
        >
          <Textarea
            id="action-reason"
            rows={4}
            autoFocus
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError('');
            }}
            placeholder={
              action === 'close'
                ? 'Mô tả biện pháp khắc phục và kết quả...'
                : 'Nhập lý do chi tiết...'
            }
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'action-error' : undefined}
          />
        </OpField>
      )}
      {error && (
        <p role="alert" id="action-error" className="op-form-error">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" className="safeops-back-control" onClick={onClose}>
          Quay lại
        </Button>
        <Button type="submit" variant={isDanger ? 'destructive' : 'default'}>
          {action === 'priority' && <Flag size={15} />}Xác nhận{' '}
          {action === 'close' ? 'đóng sự cố' : 'bản xem thử'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EvidencePreview() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="op-evidence"
        aria-label="Xem minh chứng minh họa"
        onClick={() => setOpen(true)}
      >
        <span className="op-cabinet">
          <span />
          <span />
          <span />
        </span>
        <span>
          <ImageIcon size={16} />
          Minh chứng minh họa
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Minh chứng minh họa</DialogTitle>
            <DialogDescription>
              Hình mô phỏng tủ điện để xem bố cục, không phải ảnh hiện trường thực tế.
            </DialogDescription>
          </DialogHeader>
          <div className="op-evidence-large">
            <span className="op-cabinet">
              <span />
              <span />
              <span />
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
