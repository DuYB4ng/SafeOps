'use client';

import { useRef, useState } from 'react';
import { Command, Search, Siren, X } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { DispatchDialog, type DispatchSelection } from '@/components/common/DispatchDialog';
import { IncidentStatusBadge } from '@/components/common/IncidentStatusBadge';
import { SeverityBadge } from '@/components/common/SeverityBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { DashboardIncident } from '@/types/incidents';
import { useKeyboardShortcut } from '@/hooks/useKeyboardShortcut';
import { dashboardIncidents, dashboardUnits } from '../fixtures';
import { useIncidentFilters } from '../hooks/useIncidentFilters';
import { DashboardMetrics } from './DashboardMetrics';
import { AreaSummary } from './AreaSummary';
import { TacticalMap } from './TacticalMap';
import { IncidentFeed } from './IncidentFeed';

export function AdminDashboard() {
  const searchInput = useRef<HTMLInputElement>(null);
  const { search, setSearch, priority, setPriority, incidents, resetFilters } =
    useIncidentFilters(dashboardIncidents);
  const [selected, setSelected] = useState<DashboardIncident>(dashboardIncidents[2]);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [dispatchTrigger, setDispatchTrigger] = useState<HTMLButtonElement | null>(null);
  const [details, setDetails] = useState<DashboardIncident | null>(null);
  const [detailsTrigger, setDetailsTrigger] = useState<HTMLButtonElement | null>(null);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  useKeyboardShortcut('k', () => searchInput.current?.focus(), {
    ctrlOrMeta: true,
    preventDefault: true,
  });

  function previewDispatch(selection: DispatchSelection) {
    const unit = dashboardUnits.find((item) => item.id === selection.unitId);
    toast.success('Đã ghi nhận lựa chọn mẫu', {
      description: `${selected.code} · ${selection.priority} · ${unit?.label.split(' — ')[0]}. Chưa gửi lệnh thật.`,
    });
  }

  function requestCancel() {
    setDispatchOpen(false);
    setReason('');
    setReasonError('');
    setReasonOpen(true);
  }

  function openDetails(incident: DashboardIncident, trigger: HTMLButtonElement | null = null) {
    setDetails(incident);
    setDetailsTrigger(trigger);
  }

  return (
    <AppShell
      title="Tổng quan điều hành SafeOps"
      headerSearch={
        <div className="dashboard-search">
          <Search size={14} aria-hidden="true" />
          <Input
            ref={searchInput}
            aria-label="Tìm sự cố, vị trí, đơn vị"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm mã sự cố (INC-#), vị trí, đơn vị..."
          />
          {search && (
            <button type="button" aria-label="Xóa tìm kiếm" onClick={() => setSearch('')}>
              <X size={13} />
            </button>
          )}
          <kbd>
            <Command size={10} /> K
          </kbd>
        </div>
      }
      headerActions={
        <Button
          className="dashboard-sos"
          size="sm"
          onClick={() =>
            toast.info('SOS · Bản xem thử', {
              description: 'Chức năng phát cảnh báo khẩn cấp chưa kết nối hệ thống.',
            })
          }
        >
          <Siren size={14} />
          SOS
        </Button>
      }
    >
      <h1 className="sr-only">Tổng quan điều hành SafeOps</h1>
      <DashboardMetrics />
      <div className="dashboard-workspace-grid">
        <TacticalMap onSelectIncident={() => openDetails(dashboardIncidents[0])} />
        <AreaSummary />
      </div>
      <IncidentFeed
        incidents={incidents}
        priority={priority}
        onPriorityChange={setPriority}
        onReset={resetFilters}
        onDetails={openDetails}
        onDispatch={(incident, trigger) => {
          setSelected(incident);
          setDispatchTrigger(trigger);
          setDispatchOpen(true);
        }}
      />

      <DispatchDialog
        key={selected.id}
        open={dispatchOpen}
        onOpenChange={setDispatchOpen}
        incidentCode={`#${selected.code}`}
        location={selected.location}
        initialPriority={selected.priority}
        returnFocusTo={dispatchTrigger}
        units={dashboardUnits}
        allowedActions={selected.allowedActions}
        onConfirm={previewDispatch}
        onRequestCancel={requestCancel}
      />

      <Dialog
        open={Boolean(details)}
        onOpenChange={(open) => {
          if (!open) setDetails(null);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            if (detailsTrigger?.isConnected) {
              event.preventDefault();
              detailsTrigger.focus();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Chi tiết sự cố #{details?.code}</DialogTitle>
            <DialogDescription>Thông tin minh họa của trung tâm điều hành.</DialogDescription>
          </DialogHeader>
          {details && (
            <div className="incident-detail">
              <h3>{details.title}</h3>
              <div className="flex flex-wrap gap-2">
                <SeverityBadge priority={details.priority} />
                <IncidentStatusBadge status={details.status} />
              </div>
              <dl>
                <dt>Vị trí</dt>
                <dd>{details.location}</dd>
                <dt>Khu vực</dt>
                <dd>{details.area}</dd>
                <dt>Tiếp nhận</dt>
                <dd>
                  {details.time} · {details.date}
                </dd>
                <dt>Nguồn</dt>
                <dd>{details.source}</dd>
                <dt>Lực lượng</dt>
                <dd>{details.unit ?? 'Chưa phân công'}</dd>
              </dl>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={reasonOpen} onOpenChange={setReasonOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lý do hủy / báo cáo giả</DialogTitle>
            <DialogDescription>
              Nhập lý do cho sự cố #{selected.code}. Đây là thao tác mẫu.
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!reason.trim()) {
                setReasonError('Vui lòng nhập lý do.');
                return;
              }
              toast.info('Đã ghi nhận lý do mẫu', { description: reason.trim() });
              setReasonOpen(false);
            }}
          >
            <Label htmlFor="dashboard-cancel-reason">Lý do bắt buộc</Label>
            <Textarea
              id="dashboard-cancel-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setReasonError('');
              }}
              aria-required="true"
              aria-invalid={Boolean(reasonError)}
              aria-describedby={reasonError ? 'dashboard-reason-error' : undefined}
            />
            {reasonError && (
              <p role="alert" id="dashboard-reason-error" className="text-sm text-destructive">
                {reasonError}
              </p>
            )}
            <Button type="submit">Xác nhận hủy (mẫu)</Button>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
