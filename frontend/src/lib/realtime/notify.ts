'use client';

import { createElement, type ReactNode } from 'react';
import { toast } from 'sonner';
import { getNotificationLink } from '@/lib/notification-link';
import { useUiStore } from '@/stores/ui.store';
import type { UserRole } from '@/types/enums';
import { playAlertSound } from './alert-sound';
import {
  SOCKET_EVENTS,
  type SocketEventName,
  type SocketEventPayloads,
} from '@/types/socket-events';

export interface RealtimeNavigationTarget {
  href: string;
  hint: string;
  notificationId?: string;
}

export interface RealtimeNotifyContext {
  role?: UserRole | null;
  onNavigate?: (target: RealtimeNavigationTarget) => void;
}

export function resolveRealtimeEventTarget<E extends SocketEventName>(
  event: E,
  payload: SocketEventPayloads[E],
  role?: UserRole | null,
): RealtimeNavigationTarget | null {
  if (!role) return null;

  switch (event) {
    case SOCKET_EVENTS.ALERT_CREATED: {
      const href = getNotificationLink('/alerts', role);
      return href ? { href, hint: 'Nhấn để mở hàng đợi cảnh báo →' } : null;
    }
    case SOCKET_EVENTS.DISPATCH_ASSIGNED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.DISPATCH_ASSIGNED];
      const raw = data.dispatchId
        ? `/my-tasks/${encodeURIComponent(data.dispatchId)}`
        : '/my-tasks';
      const href = getNotificationLink(raw, role) ?? getNotificationLink('/my-tasks', role);
      return href ? { href, hint: 'Nhấn để mở chi tiết nhiệm vụ →' } : null;
    }
    case SOCKET_EVENTS.SLA_BREACHED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.SLA_BREACHED];
      const raw =
        data.kind === 'CONFIRM'
          ? '/alerts'
          : data.incidentId
            ? `/incidents/${encodeURIComponent(data.incidentId)}`
            : '/incidents';
      const href = getNotificationLink(raw, role);
      if (!href) return null;
      return {
        href,
        hint:
          data.kind === 'CONFIRM'
            ? 'Nhấn để mở hàng đợi cảnh báo →'
            : 'Nhấn để mở chi tiết sự cố →',
      };
    }
    case SOCKET_EVENTS.NOTIFICATION_CREATED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.NOTIFICATION_CREATED];
      const href =
        getNotificationLink(data.link ?? null, role) ?? getNotificationLink('/notifications', role);
      return href
        ? { href, notificationId: data.notificationId, hint: 'Nhấn để xem chi tiết →' }
        : null;
    }
    default:
      return null;
  }
}

function showRealtimeToast(
  kind: 'info' | 'warning' | 'error',
  toastId: string,
  title: string,
  description: string | undefined,
  target: RealtimeNavigationTarget | null,
  onNavigate?: (target: RealtimeNavigationTarget) => void,
): void {
  const trigger = toast[kind];

  if (!target || !onNavigate) {
    trigger(title, { id: toastId, description });
    return;
  }

  const clickableTitle = createElement(
    'button',
    {
      type: 'button',
      className:
        "block w-full cursor-pointer text-left font-medium after:absolute after:inset-0 after:content-['']",
      onClick: () => {
        toast.dismiss(toastId);
        onNavigate(target);
      },
    },
    title,
  );

  const richDescription: ReactNode = description
    ? createElement(
        'span',
        { className: 'grid gap-0.5' },
        createElement('span', null, description),
        createElement('span', { className: 'text-[11px] font-medium opacity-80' }, target.hint),
      )
    : createElement('span', { className: 'text-[11px] font-medium opacity-80' }, target.hint);

  trigger(clickableTitle, {
    id: toastId,
    description: richDescription,
    className: 'cursor-pointer transition-[filter] hover:brightness-[0.97]',
  });
}

export function notifyRealtimeEvent<E extends SocketEventName>(
  event: E,
  payload: SocketEventPayloads[E],
  context?: RealtimeNotifyContext,
): void {
  const target = resolveRealtimeEventTarget(event, payload, context?.role);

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
      showRealtimeToast(
        urgent ? 'warning' : 'info',
        `alert-${data.alertId}`,
        urgent
          ? `Cảnh báo khẩn (${data.priority}): ${data.summary}`
          : `Cảnh báo mới: ${data.summary}`,
        undefined,
        target,
        context?.onNavigate,
      );
      break;
    }
    case SOCKET_EVENTS.DISPATCH_ASSIGNED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.DISPATCH_ASSIGNED];
      showRealtimeToast(
        'warning',
        `dispatch-${data.dispatchId}`,
        `Lệnh điều phối mới: ${data.incidentCode}`,
        data.instruction || 'Vui lòng kiểm tra mục Nhiệm vụ của tôi.',
        target,
        context?.onNavigate,
      );
      break;
    }
    case SOCKET_EVENTS.SLA_BREACHED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.SLA_BREACHED];
      useUiStore.getState().pushSlaAlert(data);
      playAlertSound();
      const label = data.kind === 'CONFIRM' ? 'SLA xác nhận cảnh báo' : 'SLA điều phối sự cố';
      showRealtimeToast(
        'error',
        `sla-${data.eventId}`,
        `Quá hạn ${label} (${data.overdueMinutes} phút)`,
        undefined,
        target,
        context?.onNavigate,
      );
      break;
    }
    case SOCKET_EVENTS.NOTIFICATION_CREATED: {
      const data = payload as SocketEventPayloads[typeof SOCKET_EVENTS.NOTIFICATION_CREATED];
      showRealtimeToast(
        'info',
        `noti-${data.notificationId}`,
        data.title,
        data.body,
        target,
        context?.onNavigate,
      );
      break;
    }
    default:
      break;
  }
}
