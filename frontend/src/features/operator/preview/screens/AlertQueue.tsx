'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import Link from 'next/link';
import { Copy, MapPin, PhoneIncoming, Radio, Smartphone, Clock3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { formatTimeVN } from '@/lib/datetime';
import { previewHref } from '../../components/OperatorWorkspace';
import { OpEmpty, OpField, OpHeading, OpSelect } from '../../components/OperatorControls';
import {
  EvidencePreview,
  OperatorDialogs,
  type OperatorDialogAction,
} from '../../components/OperatorDialogs';
import { previewAlerts, previewIncidents } from '../fixtures';

const sourceLabels = { AUTOMATED: 'Cảm biến IoT', OPERATOR: 'Cuộc gọi', REPORTER: 'App Cư dân' };
export function AlertQueue() {
  const [source, setSource] = useState('ALL');
  const [tab, setTab] = useState('ALL');
  const [selected, setSelected] = useState(previewAlerts[0].id);
  const [type, setType] = useState('Hỏa hoạn');
  const [priority, setPriority] = useState('CRITICAL');
  const [dialog, setDialog] = useState<OperatorDialogAction | null>(null);
  const alerts = previewAlerts.filter(
    (item) =>
      (source === 'ALL' || item.source === source) && (tab !== 'DUPLICATE' || item.duplicateId),
  );
  const alert = alerts.find((item) => item.id === selected) ?? alerts[0];
  const duplicate = previewIncidents.find((item) => item.id === alert?.duplicateId);
  return (
    <>
      <OpHeading
        title="Tiếp nhận & Xác minh cảnh báo"
        description="Đối chiếu hiện trường, kiểm tra trùng lặp và ra quyết định ngay."
      >
        <Button asChild>
          <Link href={previewHref('/alerts/new')}>
            <PhoneIncoming size={17} />
            Nhập cuộc gọi
          </Link>
        </Button>
      </OpHeading>
      <div className="op-filter-bar">
        <div className="op-tabs">
          {[
            { value: 'ALL', label: `Tất cả (${previewAlerts.length})` },
            { value: 'NEW', label: `Chờ xác minh (${previewAlerts.length})` },
            {
              value: 'DUPLICATE',
              label: `Gợi ý trùng (${previewAlerts.filter((item) => item.duplicateId).length})`,
            },
          ].map((item) => (
            <Button
              key={item.value}
              variant="ghost"
              aria-pressed={tab === item.value}
              onClick={() => setTab(item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <OpSelect
          label="Lọc theo nguồn tin"
          value={source}
          onChange={(value) => {
            setSource(value);
            setType('NONE');
            setPriority('NONE');
          }}
          options={[
            { value: 'ALL', label: 'Tất cả nguồn tin' },
            ...Object.entries(sourceLabels).map(([value, label]) => ({ value, label })),
          ]}
        />
      </div>
      <div className="op-split op-alert-split">
        <section className="op-record-list" aria-label="Danh sách cảnh báo">
          {alerts.map((item) => {
            const Icon =
              item.source === 'AUTOMATED'
                ? Radio
                : item.source === 'OPERATOR'
                  ? PhoneIncoming
                  : Smartphone;
            return (
              <button
                type="button"
                className="op-alert-card"
                key={item.id}
                aria-pressed={alert?.id === item.id}
                onClick={() => {
                  setSelected(item.id);
                  setPriority(item.priority ?? 'NONE');
                  setType('NONE');
                }}
              >
                <div className="op-row-between">
                  <div className="op-actions">
                    <span className="op-code">#{item.code}</span>
                    <span className="op-source">
                      <Icon size={13} />
                      {sourceLabels[item.source]}
                    </span>
                  </div>
                  <span className="op-wait">
                    <Clock3 size={13} />
                    Chờ {item.waitLabel}
                  </span>
                </div>
                <h2>{item.title}</h2>
                <div className="op-row-between">
                  <span className="op-location">
                    <MapPin size={15} />
                    {item.location}
                  </span>
                  <div className="op-actions">
                    {item.priority ? (
                      <SeverityBadge priority={item.priority} />
                    ) : (
                      <span className="op-pill neutral">Chưa phân loại</span>
                    )}
                    <span className="op-pill pending">Chờ xác minh</span>
                  </div>
                </div>
              </button>
            );
          })}
          {!alerts.length && <OpEmpty />}
        </section>
        {alert ? (
          <section className="op-card" aria-label="Xác minh cảnh báo">
            <div className="op-card-heading">
              <div className="op-actions">
                <h2>#{alert.code}</h2>
                <span className="op-pill pending">Chờ xác minh</span>
              </div>
              <p>
                Nhận lúc {formatTimeVN(alert.receivedAt)} từ {sourceLabels[alert.source]}
              </p>
            </div>
            <div className="op-card-body op-stack">
              <div className="op-two-fields">
                <div>
                  <span className="op-eyebrow">Minh chứng</span>
                  <EvidencePreview />
                </div>
                <div>
                  <span className="op-eyebrow">Vị trí ghi nhận</span>
                  <LocationPickerMap key={alert.id} value={alert} readOnly height={146} />
                </div>
              </div>
              <h3>{alert.title}</h3>
              <div className="op-two-fields">
                <OpField id="verify-type" label="Loại sự cố">
                  <OpSelect
                    id="verify-type"
                    label="Loại sự cố xác minh"
                    value={type}
                    onChange={setType}
                    options={[
                      { value: 'NONE', label: 'Chọn loại sự cố' },
                      'Hỏa hoạn',
                      'Sự cố hạ tầng',
                      'An ninh',
                      'Y tế',
                      'Khác',
                    ]}
                  />
                </OpField>
                <OpField id="verify-priority" label="Mức độ ưu tiên">
                  <OpSelect
                    id="verify-priority"
                    label="Ưu tiên xác minh"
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
              {duplicate && (
                <div className="op-duplicate">
                  <strong>
                    <Copy size={16} />
                    Gợi ý sự cố trùng lặp
                  </strong>
                  <Link href={previewHref(`/incidents/${duplicate.id}`)}>
                    {duplicate.code} — {duplicate.title}
                  </Link>
                  <small>Gợi ý minh họa · Không tự động gộp</small>
                </div>
              )}
              <OpField id="verify-note" label="Ghi chú xác minh">
                <Textarea
                  key={alert.id}
                  id="verify-note"
                  rows={3}
                  placeholder="Nhập thông tin đối chiếu hiện trường…"
                />
              </OpField>
            </div>
            <div className="op-card-footer">
              {alert.allowedActions.includes('DISMISS') && (
                <Button
                  variant="outline"
                  className="op-danger-button"
                  onClick={() => setDialog('dismiss')}
                >
                  Loại bỏ
                </Button>
              )}
              <div className="op-actions">
                {alert.allowedActions.includes('MERGE') && (
                  <Button variant="outline" onClick={() => setDialog('merge')}>
                    Gộp cảnh báo
                  </Button>
                )}
                {alert.allowedActions.includes('CONFIRM') && (
                  <Button
                    onClick={() => {
                      if (type === 'NONE' || priority === 'NONE') {
                        toast.error('Vui lòng chọn loại sự cố và mức ưu tiên.');
                        return;
                      }
                      setDialog('confirm');
                    }}
                  >
                    Xác nhận
                  </Button>
                )}
              </div>
            </div>
          </section>
        ) : (
          <OpEmpty message="Không có cảnh báo để xác minh." />
        )}
      </div>
      <OperatorDialogs
        action={dialog}
        context={alert ? `${alert.code} · ${type} · ${priority}` : ''}
        onClose={() => setDialog(null)}
      />
    </>
  );
}
