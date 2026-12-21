'use client';

import { createContext, useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/auth.service';
import { createSafeOpsSocket } from '@/lib/socket';
import { attachSocketSession } from '@/lib/realtime/session-lifecycle';
import {
  createEventDeduplicator,
  createQueryClientInvalidator,
  getInvalidationKeys,
} from '@/lib/realtime/event-handlers';
import { notifyRealtimeEvent } from '@/lib/realtime/notify';
import { disableAlertSound } from '@/lib/realtime/alert-sound';
import { useUiStore } from '@/stores/ui.store';
import {
  SOCKET_EVENTS,
  type SocketEventName,
  type SocketEventPayloads,
} from '@/types/socket-events';

const ALL_SOCKET_EVENTS: readonly SocketEventName[] = Object.values(SOCKET_EVENTS);

export const SocketContext = createContext<{ reconnect: () => void } | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { status, accessToken } = useAuth();
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const reconnect = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || socket.connected) return;
    useUiStore.getState().setConnectionStatus('reconnecting');
    socket.connect();
  }, []);
  const context = useMemo(() => ({ reconnect }), [reconnect]);

  useEffect(() => {
    const setConnectionStatus = useUiStore.getState().setConnectionStatus;

    if (status !== 'authenticated' || !accessToken) {
      disableAlertSound();
      useUiStore.getState().clearSlaAlerts();
      useUiStore.getState().clearCriticalAlerts();
      if (socketRef.current) {
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnectionStatus('disconnected');
      return;
    }

    const socket = createSafeOpsSocket(accessToken);
    socketRef.current = socket;

    const dedupe = createEventDeduplicator(50);
    const invalidator = createQueryClientInvalidator(queryClient, 300);
    const detachSession = attachSocketSession(socket, {
      refresh: authService.refresh,
      logout: authService.logout,
      setConnectionStatus,
    });

    socket.on('connect', () => {
      setConnectionStatus('connected');
      invalidator.clear();
      // NFR-06 / FR-RT-03: Đồng bộ lại toàn bộ truy vấn đang hoạt động sau mỗi lần kết nối/kết nối lại.
      void queryClient.invalidateQueries();
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionStatus('reconnecting');
    });

    for (const eventName of ALL_SOCKET_EVENTS) {
      socket.on(eventName, (payload: SocketEventPayloads[typeof eventName]) => {
        if (!payload || typeof payload !== 'object') return;
        if (dedupe.isDuplicate(payload.eventId)) return;
        const keys = getInvalidationKeys(eventName, payload);
        if (keys.length > 0) invalidator.schedule(keys);
        notifyRealtimeEvent(eventName, payload);
      });
    }

    setConnectionStatus('reconnecting');
    socket.connect();

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      detachSession();
      invalidator.clear();
      dedupe.clear();
      socket.removeAllListeners();
      socket.io.off('reconnect_attempt');
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
    // End the transport in the same turn as logout/session invalidation, rather
    // than waiting for React to render while the logout HTTP request is pending.
    const unsubscribe = authService.session.subscribe(() => {
      if (authService.session.getSnapshot().status !== 'authenticated') {
        disableAlertSound();
        useUiStore.getState().clearSlaAlerts();
        useUiStore.getState().clearCriticalAlerts();
        stop();
        setConnectionStatus('disconnected');
      }
    });

    return () => {
      unsubscribe();
      stop();
    };
  }, [status, accessToken, queryClient]);

  return <SocketContext.Provider value={context}>{children}</SocketContext.Provider>;
}
