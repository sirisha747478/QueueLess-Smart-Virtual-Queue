
import { useEffect, useRef, useState } from 'react';
import type { NotificationDTO, RealtimeEventMessage } from '../../shared/types';

export type SocketConnectionState = 'connecting' | 'connected' | 'reconnecting';

interface UseQueueSocketOptions {
  authToken: string | null;
  onQueueChange: () => void;
  onNotification?: (notification: NotificationDTO) => void;
}

export function useQueueSocket({
  authToken,
  onQueueChange,
  onNotification,
}: UseQueueSocketOptions): SocketConnectionState {
  const [status, setStatus] = useState<SocketConnectionState>('connecting');
  const socketRef = useRef<WebSocket | null>(null);
  const tokenRef = useRef<string | null>(authToken);
  const onQueueChangeRef = useRef(onQueueChange);
  const onNotificationRef = useRef(onNotification);
  const hadConnectedOnceRef = useRef(false);

  tokenRef.current = authToken;
  onQueueChangeRef.current = onQueueChange;
  onNotificationRef.current = onNotification;

  useEffect(() => {
    let active = true;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (!active) return;

      // Connect to the deployed Spring Boot backend.
      const backendUrl = (
        import.meta.env.VITE_BACKEND_URL || window.location.origin
      ).replace(/\/+$/, '');

      const wsProtocol = backendUrl.startsWith('https://') ? 'wss:' : 'ws:';
      const wsBaseUrl = backendUrl.replace(/^https?:/, wsProtocol);
      const url = `${wsBaseUrl}/ws`;

      const ws = new WebSocket(url);
      socketRef.current = ws;

      ws.onopen = () => {
        if (!active) {
          ws.close();
          return;
        }

        reconnectAttempt = 0;
        setStatus('connected');

        ws.send(JSON.stringify({ type: 'subscribe', rooms: ['global'] }));

        if (tokenRef.current) {
          ws.send(JSON.stringify({ type: 'auth', token: tokenRef.current }));
        }

        if (hadConnectedOnceRef.current) {
          onQueueChangeRef.current();
        }

        hadConnectedOnceRef.current = true;
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as RealtimeEventMessage;

          if (msg.type === 'queue:updated' || msg.type === 'counter:updated') {
            onQueueChangeRef.current();
          } else if (
            msg.type === 'notification:created' &&
            onNotificationRef.current
          ) {
            onNotificationRef.current(msg.notification);
          }
        } catch {
          // Ignore malformed messages.
        }
      };

      ws.onclose = () => {
        if (!active) return;

        setStatus('reconnecting');

        const delay = Math.min(
          10_000,
          800 * Math.pow(1.6, reconnectAttempt)
        );

        reconnectAttempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      active = false;

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const ws = socketRef.current;

    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    if (authToken) {
      ws.send(JSON.stringify({ type: 'auth', token: authToken }));
    } else {
      ws.send(JSON.stringify({ type: 'logout' }));
    }
  }, [authToken]);

  return status;
}
