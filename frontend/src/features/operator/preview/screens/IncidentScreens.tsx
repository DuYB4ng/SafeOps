'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  CircleCheck,
  Edit3,
  Flag,
  MapPin,
  Plus,
  PhoneIncoming,
  Search,
  Send,
  SlidersHorizontal,
  Timer,
  Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { DispatchDialog } from '@/components/common/DispatchDialog';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { formatDateTimeVN, formatDateVN } from '@/lib/datetime';
import { normalizeVietnameseSearch } from '@/lib/search';
import { previewHref } from '../../components/OperatorWorkspace';
import { OpEmpty, OpHeading, OpPagination, OpSelect } from '../../components/OperatorControls';
import {
  EvidencePreview,
  OperatorDialogs,
  showPreviewResult,
  type OperatorDialogAction,
} from '../../components/OperatorDialogs';
import { previewIncidents, previewUnits } from '../fixtures';
import type { OperatorIncident } from '@/types/operator';

export function IncidentScreens({ incidentId }: { incidentId?: string }) {
  return incidentId ? <IncidentDetail incidentId={incidentId} /> : <IncidentList />;
}
function IncidentList() {
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [type, setType] = useState('ALL');
  const [expanded, setExpanded] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState('5');
  const query = normalizeVietnameseSearch(search);
  const incidents = previewIncidents.filter((item) => {
    const date = formatDateVN(item.receivedAt).split('/').reverse().join('-');
    return (
      normalizeVietnameseSearch(`${item.code} ${item.title} ${item.location}`).includes(query) &&
      (priority === 'ALL' || item.priority === priority) &&
      (status === 'ALL' || item.status === status) &&
      (type === 'ALL' || item.type === type) &&
      (!start || date >= start) &&
      (!end || date <= end)
    );
  });
  const shown = incidents.slice((page - 1) * Number(pageSize), page * Number(pageSize));
  return (
    <>
      <OpHeading
        title="Quản lý & Điều phối sự cố"
        description="Theo dõi hồ sơ, lực lượng phụ trách và thời hạn xử lý."
      >
        <Button asChild>
          <Link href={previewHref('/incidents/new')}>
            <Plus size={17} />
            Tạo sự cố
          </Link>
        </Button>
      </OpHeading>
      <section className="op-card">
        <div className="op-filter-bar op-no-border">
          <div className="op-search">
            <Search size={17} />
            <Input
              aria-label="Tìm sự cố"
              placeholder="Tìm mã, tiêu đề, địa điểm…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <OpSelect
            label="Lọc ưu tiên"
            value={priority}
            onChange={(v) => {
              setPriority(v);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Tất cả ưu tiên' },
              'CRITICAL',
              'HIGH',
              'MEDIUM',
              'LOW',
            ]}
          />
          <OpSelect
            label="Lọc trạng thái"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              'NEW',
              'CONFIRMED',
              'DISPATCHED',
              'IN_PROGRESS',
              'RESOLVED',
              'CLOSED',
              'CANCELLED',
            ]}
          />
          <Button variant="outline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={16} />
            Bộ lọc mở rộng
            <ChevronDown size={14} />
          </Button>
        </div>
        {expanded && (
          <div className="op-filter-extra">
            <OpSelect
              label="Lọc loại sự cố"
              value={type}
              onChange={(v) => {
                setType(v);
                setPage(1);
              }}
              options={[
                { value: 'ALL', label: 'Tất cả loại' },
                ...new Set(previewIncidents.map((item) => item.type)),
              ]}
            />
            <label>
              Từ ngày
              <Input
                type="date"
                aria-label="Từ ngày"
                value={start}
                max={end || undefined}
                onChange={(e) => {
                  setStart(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label>
              Đến ngày
              <Input
                type="date"
                aria-label="Đến ngày"
                value={end}
                min={start || undefined}
                onChange={(e) => {
                  setEnd(e.target.value);
                  setPage(1);
                }}
              />
            </label>
          </div>
        )}
        <div className="op-table-scroll">
          <table className="op-table">
            <thead>
              <tr>
                <th>Mã / Tiêu đề</th>
                <th>Địa điểm</th>
                <th>Ưu tiên</th>
                <th>Trạng thái</th>
                <th>Lực lượng</th>
                <th>SLA</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link className="op-code" href={previewHref(`/incidents/${item.id}`)}>
                      {item.code}
                    </Link>
                    <strong className="op-table-title">{item.title}</strong>
                  </td>
                  <td>{item.location}</td>
                  <td>
                    <SeverityBadge priority={item.priority} />
                  </td>
                  <td>
                    <IncidentStatusBadge status={item.status} />
                  </td>
                  <td>{item.unit ?? 'Chưa điều phối'}</td>
                  <td>
                    {item.overdue ? (
                      <span className="op-overdue">
                        <Timer size={14} />
                        Quá SLA · mẫu
                      </span>
                    ) : (
                      <span className="op-muted">—</span>
                    )}
                  </td>
                  <td>
                    <Link className="op-table-link" href={previewHref(`/incidents/${item.id}`)}>
                      Xem hồ sơ
                      <ArrowUpRight size={14} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!shown.length && <OpEmpty />}
        <div className="op-list-footer">
          <OpSelect
            label="Số dòng mỗi trang"
            value={pageSize}
            onChange={(v) => {
              setPageSize(v);
              setPage(1);
            }}
            options={['3', '5', '10']}
          />
          <OpPagination
            page={page}
            onPage={setPage}
            total={incidents.length}
            pageSize={Number(pageSize)}
          />
        </div>
      </section>
    </>
  );
}

function IncidentDetail({ incidentId }: { incidentId: string }) {
  const incident = previewIncidents.find((item) => item.id === incidentId);
  const [dialog, setDialog] = useState<OperatorDialogAction | null>(null);
  const [dispatch, setDispatch] = useState(false);
  const [phone, setPhone] = useState(false);
  if (!incident)
    return (
      <>
        <Link href={previewHref('/incidents')} className="op-back-link safeops-back-control">
          <ArrowLeft size={16} />
          Danh sách sự cố
        </Link>
        <OpEmpty message="Không tìm thấy hồ sơ trong bộ dữ liệu minh họa." />
      </>
    );
  const allowed = incident.allowedActions;
  return (
    <>
      <div className="op-row-between">
        <Link href={previewHref('/incidents')} className="op-back-link safeops-back-control">
          <ArrowLeft size={16} />
          Danh sách sự cố
        </Link>
        {incident.overdue && (
          <span className="op-pill danger">
            <Timer size={14} />
            Quá hạn SLA · Minh họa
          </span>
        )}
      </div>
      <section className="op-card op-detail-heading">
        <div className="op-actions">
          <span className="op-code">{incident.code}</span>
          <SeverityBadge priority={incident.priority} />
          <IncidentStatusBadge status={incident.status} />
        </div>
        <h1>
          {incident.title} — {incident.location}
        </h1>
        <div className="op-row-between">
          <div className="op-actions">
            {allowed.includes('DISPATCH') && (
              <Button onClick={() => setDispatch(true)}>
                <Send size={16} />
                Điều phối lực lượng
              </Button>
            )}
            {allowed.includes('UPDATE') && (
              <Button variant="outline" onClick={() => setDialog('edit')}>
                <Edit3 size={16} />
                Chỉnh sửa
              </Button>
            )}
            {allowed.includes('CHANGE_PRIORITY') && (
              <Button variant="outline" onClick={() => setDialog('priority')}>
                <Flag size={16} />
                Đổi ưu tiên
              </Button>
            )}
            {allowed.includes('CLOSE') && (
              <Button onClick={() => setDialog('close')}>
                <CircleCheck size={16} />
                Đóng sự cố
              </Button>
            )}
          </div>
          {allowed.includes('CANCEL') && (
            <Button
              variant="outline"
              className="op-danger-button"
              onClick={() => setDialog('cancel')}
            >
              Hủy sự cố
            </Button>
          )}
        </div>
      </section>
      <div className="op-split op-detail-split">
        <div className="op-stack">
          <section className="op-card">
            <div className="op-card-heading">
              <h2>Thông tin sự cố</h2>
            </div>
            <div className="op-card-body">
              <dl className="op-description-grid">
                <div>
                  <dt>Loại sự cố</dt>
                  <dd>{incident.type}</dd>
                </div>
                <div>
                  <dt>Nguồn tiếp nhận</dt>
                  <dd>Cuộc gọi · Dữ liệu minh họa</dd>
                </div>
                <div>
                  <dt>Thời điểm tiếp nhận</dt>
                  <dd>{formatDateTimeVN(incident.receivedAt)}</dd>
                </div>
                <div>
                  <dt>Người xác minh</dt>
                  <dd>Điều phối viên mẫu</dd>
                </div>
              </dl>
              <span className="op-eyebrow">Mô tả hiện trường</span>
              <p className="op-description">{incident.description}</p>
            </div>
          </section>
          <section className="op-card">
            <div className="op-card-heading op-row-between">
              <h2>Các lệnh điều phối</h2>
              {allowed.includes('DISPATCH') && (
                <Button size="sm" variant="ghost" onClick={() => setDispatch(true)}>
                  + Giao thêm đơn vị
                </Button>
              )}
            </div>
            <div className="op-card-body">
              {incident.unit ? (
                <div className="op-dispatch-record">
                  <div className="op-row-between">
                    <strong>{incident.unit}</strong>
                    <span className="op-pill info">
                      {incident.status === 'RESOLVED' ? 'Đã hoàn thành' : 'Đang thực hiện'}
                    </span>
                  </div>
                  <p>Chỉ dẫn: Tiếp cận an toàn, kiểm tra khu vực và cập nhật tình hình.</p>
                  <small>Lệnh minh họa · Không có ETA theo dõi liên tục</small>
                  {allowed.includes('DISPATCH') && (
                    <Button variant="outline" size="sm" onClick={() => setDialog('recall')}>
                      <Undo2 size={14} />
                      Thu hồi lệnh
                    </Button>
                  )}
                </div>
              ) : (
                <OpEmpty message="Chưa có lệnh điều phối." />
              )}
            </div>
          </section>
          <section className="op-card">
            <div className="op-card-heading">
              <h2>Timeline xử lý</h2>
              <p>Nhật ký chỉ đọc · Dữ liệu mẫu</p>
            </div>
            <div className="op-card-body">
              <ol className="op-timeline">
                {incident.unit && (
                  <li>
                    <span className="op-timeline-dot">
                      <Send size={13} />
                    </span>
                    <strong>Giao lệnh cho {incident.unit}</strong>
                    <p>Điều phối viên mẫu · Chỉ dẫn tiếp cận an toàn</p>
                  </li>
                )}
                <li>
                  <span className="op-timeline-dot">
                    <CircleCheck size={13} />
                  </span>
                  <strong>Xác nhận sự cố từ cảnh báo</strong>
                  <p>Điều phối viên mẫu · Ưu tiên {incident.priority}</p>
                </li>
                <li>
                  <span className="op-timeline-dot">
                    <PhoneIncoming size={13} />
                  </span>
                  <strong>Tiếp nhận thông tin ban đầu</strong>
                  <p>{formatDateTimeVN(incident.receivedAt)} · Hệ thống</p>
                </li>
              </ol>
            </div>
          </section>
        </div>
        <aside className="op-stack">
          <section className="op-card">
            <div className="op-card-heading op-row-between">
              <h2>Vị trí hiện trường</h2>
              <Link href={previewHref('/map')}>Mở bản đồ</Link>
            </div>
            <div className="op-card-body">
              <LocationPickerMap value={incident} readOnly height={230} />
              <p className="op-location">
                <MapPin size={15} />
                {incident.location}
              </p>
            </div>
          </section>
          <section className="op-card">
            <div className="op-card-heading">
              <h2>Minh chứng hiện trường</h2>
            </div>
            <div className="op-card-body">
              <EvidencePreview />
            </div>
          </section>
          <section className="op-card">
            <div className="op-card-heading op-row-between">
              <h2>Người báo cáo</h2>
              <span className="op-pill info">Theo quyền Operator</span>
            </div>
            <div className="op-card-body">
              <strong>Người báo cáo minh họa</strong>
              <p className="op-muted">Thông tin liên hệ giả lập</p>
              <div className="op-row-between">
                <span>{phone ? '0900 000 000 · Số mẫu' : '0900 ••• •••'}</span>
                <Button variant="ghost" size="sm" onClick={() => setPhone(!phone)}>
                  {phone ? 'Ẩn SĐT' : 'Hiện SĐT'}
                </Button>
              </div>
            </div>
          </section>
        </aside>
      </div>
      <OperatorDispatch incident={incident} open={dispatch} onOpenChange={setDispatch} />
      <OperatorDialogs
        action={dialog}
        incident={incident}
        context={`${incident.code}${dialog === 'recall' ? ` · ${incident.unit}` : ''}`}
        onClose={() => setDialog(null)}
      />
    </>
  );
}
export function OperatorDispatch({
  incident,
  open,
  onOpenChange,
}: {
  incident: OperatorIncident;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <DispatchDialog
      className="operator-dispatch-dialog"
      title="Điều phối lực lượng"
      open={open}
      onOpenChange={onOpenChange}
      incidentCode={incident.code}
      location={incident.location}
      initialPriority={incident.priority}
      allowedActions={incident.allowedActions}
      units={previewUnits.map((unit) => ({
        id: unit.id,
        label: unit.name,
        status: unit.status,
        type: unit.type,
        distanceMeters: unit.distanceMeters,
        recommended: unit.type === 'TECHNICAL',
        area: unit.area,
      }))}
      showPriority={false}
      multiSelect
      showInstruction
      onConfirm={() => showPreviewResult('Giao lệnh điều phối')}
    />
  );
}
