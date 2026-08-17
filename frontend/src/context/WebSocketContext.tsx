import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthContext';

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: string;
}

export interface WSEvent {
  type: string;
  payload: any;
  timestamp: string;
}

interface WebSocketContextType {
  isConnected: boolean;
  toasts: ToastMessage[];
  lastEvent: WSEvent | null;
  removeToast: (id: string) => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

export const WebSocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [lastEvent, setLastEvent] = useState<WSEvent | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  const addToast = (toast: Omit<ToastMessage, 'id' | 'timestamp'>) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: ToastMessage = {
      ...toast,
      id,
      timestamp: new Date().toISOString(),
    };
    setToasts((prev) => [newToast, ...prev.slice(0, 4)]);

    setTimeout(() => {
      removeToast(id);
    }, 6000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    if (!isAuthenticated || !user) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setIsConnected(false);
      return;
    }

    const token = localStorage.getItem('access_token');
    if (!token) return;

    const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/ws';

    const connectWebSocket = () => {
      try {
        const socket = new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}`);
        wsRef.current = socket;

        socket.onopen = () => {
          setIsConnected(true);
        };

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            const { type, payload } = data;

            setLastEvent({
              type,
              payload,
              timestamp: new Date().toISOString(),
            });

            switch (type) {
              case 'message:new':
                queryClient.invalidateQueries({ queryKey: ['inbox'] });
                queryClient.invalidateQueries({ queryKey: ['stats'] });
                queryClient.invalidateQueries({ queryKey: ['security_activity'] });
                addToast({
                  type: 'info',
                  title: 'New Protected Message',
                  message: `Received from ${payload.sender_username || payload.sender_email}: "${payload.subject}"`,
                });
                break;

              case 'message:viewed':
                queryClient.invalidateQueries({ queryKey: ['sent'] });
                queryClient.invalidateQueries({ queryKey: ['stats'] });
                queryClient.invalidateQueries({ queryKey: ['security_activity'] });
                queryClient.invalidateQueries({ queryKey: ['message', payload.message_id] });
                addToast({
                  type: 'success',
                  title: 'Message Viewed',
                  message: `${payload.viewer_email} viewed message (View ${payload.view_count}/${payload.max_views || '∞'})`,
                });
                break;

              case 'message:revoked':
                queryClient.invalidateQueries({ queryKey: ['inbox'] });
                queryClient.invalidateQueries({ queryKey: ['sent'] });
                queryClient.invalidateQueries({ queryKey: ['security_activity'] });
                queryClient.invalidateQueries({ queryKey: ['message', payload.message_id] });
                addToast({
                  type: 'warning',
                  title: 'Access Revoked',
                  message: `Message "${payload.subject}" was revoked.`,
                });
                break;

              case 'message:expired':
                queryClient.invalidateQueries({ queryKey: ['inbox'] });
                queryClient.invalidateQueries({ queryKey: ['sent'] });
                queryClient.invalidateQueries({ queryKey: ['security_activity'] });
                queryClient.invalidateQueries({ queryKey: ['message', payload.message_id] });
                addToast({
                  type: 'warning',
                  title: 'Message Expired',
                  message: `Message "${payload.subject}" reached expiration limit.`,
                });
                break;

              case 'session:revoked':
                addToast({
                  type: 'error',
                  title: 'Session Revoked',
                  message: 'A device session was signed out.',
                });
                queryClient.invalidateQueries({ queryKey: ['sessions'] });
                queryClient.invalidateQueries({ queryKey: ['security_activity'] });
                break;

              default:
                break;
            }
          } catch (e) {
            console.error('Error parsing WebSocket payload', e);
          }
        };

        socket.onerror = (err) => {
          console.warn('WebSocket connection error', err);
          setIsConnected(false);
        };

        socket.onclose = () => {
          setIsConnected(false);
          // Reconnect with backoff
          if (reconnectTimeoutRef.current) {
            clearTimeout(reconnectTimeoutRef.current);
          }
          reconnectTimeoutRef.current = window.setTimeout(() => {
            if (isAuthenticated) {
              connectWebSocket();
            }
          }, 3000);
        };
      } catch (err) {
        console.error('Failed to initialize WebSocket', err);
        setIsConnected(false);
      }
    };

    connectWebSocket();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [isAuthenticated, user, queryClient]);

  return (
    <WebSocketContext.Provider value={{ isConnected, toasts, lastEvent, removeToast }}>
      {children}
    </WebSocketContext.Provider>
  );
};

export const useWebSocket = () => {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocket must be used within a WebSocketProvider');
  }
  return context;
};
