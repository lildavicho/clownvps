/**
 * WebSocket Client (Socket.IO)
 * Real-time connection for notifications and sync
 */

import { io, type Socket } from 'socket.io-client';
import { useCallback, useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const WS_API_KEY = import.meta.env.VITE_WS_API_KEY as string | undefined;

const RECONNECTION_DELAY_MAX = 10000;
const RECONNECTION_ATTEMPTS = 10;

let socket: Socket | null = null;
let isConnected = false;

type EventHandler = (data: unknown) => void;
const eventListeners: Map<string, Set<EventHandler>> = new Map();

export function initWebSocketClient(tenantId?: string | null, branchId?: string | null): void {
  if (socket) return;

  socket = io(API_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: RECONNECTION_DELAY_MAX,
    reconnectionAttempts: RECONNECTION_ATTEMPTS,
    auth: WS_API_KEY ? { apiKey: WS_API_KEY } : undefined,
  });

  socket.on('connect', () => {
    isConnected = true;
    socket?.emit('join-admins');
    if (tenantId) socket?.emit('join-tenant', tenantId);
    if (branchId) socket?.emit('join-branch', branchId);
    emitLocalEvent('connection-change', { connected: true });
  });

  socket.on('disconnect', (reason: string) => {
    isConnected = false;
    emitLocalEvent('connection-change', { connected: false, reason });
  });

  socket.on('connect_error', (error: Error) => {
    isConnected = false;
    emitLocalEvent('connection-error', { message: error.message });
  });

  socket.on('new-pending-sale', (data: unknown) => emitLocalEvent('new-pending-sale', data));
  socket.on('inventory-updated', (data: unknown) => emitLocalEvent('inventory-updated', data));
  socket.on('sale-confirmed', (data: unknown) => emitLocalEvent('sale-confirmed', data));
  socket.on('sale-cancelled', (data: unknown) => emitLocalEvent('sale-cancelled', data));
  socket.on('stock-low', (data: unknown) => emitLocalEvent('stock-low', data));
}

export function disconnectWebSocket(): void {
  if (!socket) return;
  socket.disconnect();
  socket = null;
  isConnected = false;
  emitLocalEvent('connection-change', { connected: false });
}

export function getConnectionStatus(): boolean {
  return isConnected;
}

export function addEventListener(event: string, handler: EventHandler): () => void {
  if (!eventListeners.has(event)) {
    eventListeners.set(event, new Set());
  }
  eventListeners.get(event)!.add(handler);

  return () => {
    eventListeners.get(event)?.delete(handler);
  };
}

function emitLocalEvent(event: string, data: unknown): void {
  const handlers = eventListeners.get(event);
  if (!handlers) return;
  handlers.forEach((handler) => handler(data));
}

type WebSocketMessage = {
  type: string;
  data: unknown;
  timestamp: number;
};

export function useWebSocket() {
  const [isConnectedState, setIsConnected] = useState<boolean>(isConnected);
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);

  useEffect(() => {
    const unsubscribeConnection = addEventListener('connection-change', (data) => {
      const payload = data as { connected: boolean };
      setIsConnected(payload.connected);
    });

    // Ensure we don't miss a fast connect between render and effect subscribe.
    setIsConnected(isConnected);

    const events = ['new-pending-sale', 'inventory-updated', 'sale-confirmed', 'sale-cancelled', 'stock-low'];
    const unsubscribers = events.map((event) =>
      addEventListener(event, (data) => {
        setLastMessage({
          type: event,
          data,
          timestamp: Date.now(),
        });
      })
    );

    return () => {
      unsubscribeConnection();
      unsubscribers.forEach((unsub) => unsub());
    };
  }, []);

  const onNewPendingSale = useCallback((handler: (data: unknown) => void) => addEventListener('new-pending-sale', handler), []);
  const onInventoryUpdated = useCallback(
    (handler: (data: unknown) => void) => addEventListener('inventory-updated', handler),
    []
  );
  const onSaleConfirmed = useCallback((handler: (data: unknown) => void) => addEventListener('sale-confirmed', handler), []);
  const onStockLow = useCallback((handler: (data: unknown) => void) => addEventListener('stock-low', handler), []);

  return {
    isConnected: isConnectedState,
    lastMessage,
    onNewPendingSale,
    onInventoryUpdated,
    onSaleConfirmed,
    onStockLow,
  };
}

export const wsClient = {
  initWebSocketClient,
  disconnectWebSocket,
  getConnectionStatus,
  addEventListener,
};

export default wsClient;
