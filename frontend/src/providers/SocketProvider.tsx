'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/auth.service';
import { createSafeOpsSocket } from '@/lib/socket';
import {
  createEventDeduplicator,
  createQueryClientInvalidator,
  getInvalidationKeys,
} from '@/lib/realtime/event-handlers';
import { notifyRealtimeEvent } from '@/lib/realtime/notify';
import { useUiStore } from '@/stores/ui.store';
import {
  SOCKET_EVENTS,
  type SocketEventName,
  type SocketEventPayloads,
} from '@/types/socket-events';

const ALL_SOCKET_EVENTS: readonly SocketEventName[] = Object.values(SOCKET_EVENTS);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { status, accessToken } = useAuth();
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const authRetriedRef = useRef(false);

  useEffect(() => {
    const setConnectionStatus = useUiStore.getState().setConnectionStatus;

    if (status !== 'authenticated' || !accessToken) {
      if (socketRef.current) {
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      authRetriedRef.current = false;
      setConnectionStatus('disconnected');
      return;
    }

    // Nếu đã có socket nhưng token vừa được làm mới, cập nhật auth và kết nối lại.
    if (socketRef.current) {
      socketRef.current.auth = { token: accessToken };
      socketRef.current.disconnect().connect();
      return;
    }

    const socket = createSafeOpsSocket(accessToken);
    socketRef.current = socket;

    const dedupe = createEventDeduplicator(50);
    const invalidator = createQueryClientInvalidator(queryClient, 300);

    socket.on('connect', () => {
      authRetriedRef.current = false;
      setConnectionStatus('connected');
      // NFR-06 / FR-RT-03: Đồng bộ lại toàn bộ truy vấn đang hoạt động sau mỗi lần kết nối/kết nối lại.
      void queryClient.invalidateQueries();
    });

    socket.on('disconnect', () => {
      setConnectionStatus('disconnected');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionStatus('reconnecting');
    });

    socket.on('connect_error', (err) => {
      setConnectionStatus('reconnecting');
      const isUnauthorized =
        err.message === 'UNAUTHORIZED' || err.message.toLowerCase().includes('unauthorized');
      if (isUnauthorized && !authRetriedRef.current) {
        authRetriedRef.current = true;
        void authService
          .refresh()
          .then((newToken) => {
            if (socketRef.current === socket) {
              socket.auth = { token: newToken };
              socket.connect();
            }
          })
          .catch(() => {
            void authService.logout();
          });
      }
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

    return () => {
      invalidator.clear();
      dedupe.clear();
      socket.removeAllListeners();
      socket.io.off('reconnect_attempt');
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [status, accessToken, queryClient]);

  return <>{children}</>;
}
