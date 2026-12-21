'use client';

import { toast } from 'sonner';
import { useUiStore } from '@/stores/ui.store';
import { playAlertSound } from './alert-sound';
import {
  SOCKET_EVENTS,
  type SocketEventName,
  type SocketEventPayloads,
} from '@/types/socket-events';

export function notifyRealtimeEvent<E extends SocketEventName>(
  event: E,
  payload: SocketEventPayloads[E],
): void {
  switch (event) {
    case SOCKET_EVENTS.ALERT_RESOLVED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.ALERT_RESOLVED];
      const state = useUiStore.getState();
      for (const alert of state.criticalAlerts) {
        if (alert.alertId === data.alertId) state.dismissCriticalAlert(alert.eventId);
      }
      for (const alert of state.slaAlerts) {
        if (alert.kind === 'CONFIRM' && alert.alertId === data.alertId) {
          state.dismissSlaAlert(alert.eventId);
        }
      }
      break;
    }
    case SOCKET_EVENTS.ALERT_CREATED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.ALERT_CREATED];
      const urgent = data.priority === 'CRITICAL' || data.priority === 'HIGH';
      if (data.priority === 'CRITICAL') {
        useUiStore.getState().pushCriticalAlert(data);
        playAlertSound();
      }
      if (urgent) {
        toast.warning(`Cảnh báo khẩn (${data.priority}): ${data.summary}`, {
          id: `alert-${data.alertId}`,
        });
      } else {
        toast.info(`Cảnh báo mới: ${data.summary}`, { id: `alert-${data.alertId}` });
      }
      break;
    }
    case SOCKET_EVENTS.DISPATCH_ASSIGNED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.DISPATCH_ASSIGNED];
      toast.warning(`Lệnh điều phối mới: ${data.incidentCode}`, {
        id: `dispatch-${data.dispatchId}`,
        description: data.instruction || 'Vui lòng kiểm tra mục Nhiệm vụ của tôi.',
      });
      break;
    }
    case SOCKET_EVENTS.SLA_BREACHED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.SLA_BREACHED];
      useUiStore.getState().pushSlaAlert(data);
      playAlertSound();
      const label = data.kind === 'CONFIRM' ? 'SLA xác nhận cảnh báo' : 'SLA điều phối sự cố';
      toast.error(`Quá hạn ${label} (${data.overdueMinutes} phút)`, {
        id: `sla-${data.eventId}`,
      });
      break;
    }
    case SOCKET_EVENTS.NOTIFICATION_CREATED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.NOTIFICATION_CREATED];
      toast.info(data.title, {
        id: `noti-${data.notificationId}`,
        description: data.body,
      });
      break;
    }
    default:
      break;
  }
}
