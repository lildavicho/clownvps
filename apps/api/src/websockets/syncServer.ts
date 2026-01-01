/**
 * WebSocket Server (Socket.IO)
 * Real-time notifications (tenant + branch scoped rooms).
 */

import { Server as HttpServer } from 'http';
import { Server as SocketServer, Socket } from 'socket.io';

let io: SocketServer | null = null;

const WS_API_KEY = process.env.WS_API_KEY || process.env.AUTHENTICATION_API_KEY || null;

const tenantRoom = (tenantId: string) => `tenant-${tenantId}`;
const branchRoom = (branchId: string) => `branch-${branchId}`;

export function initWebSocketServer(httpServer: HttpServer): SocketServer {
  io = new SocketServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Basic API-key auth in handshake (optional if WS_API_KEY is not set)
  io.use((socket, next) => {
    if (!WS_API_KEY) return next();

    const authKey = typeof socket.handshake.auth?.apiKey === 'string' ? socket.handshake.auth.apiKey : null;
    const headerKey = typeof socket.handshake.headers['x-api-key'] === 'string' ? socket.handshake.headers['x-api-key'] : null;
    const queryKey = typeof socket.handshake.query.api_key === 'string' ? socket.handshake.query.api_key : null;

    const provided = authKey || headerKey || queryKey;
    if (provided !== WS_API_KEY) {
      return next(new Error('Unauthorized'));
    }

    return next();
  });

  io.on('connection', (socket: Socket) => {
    socket.on('join-admins', () => {
      socket.join('admins');
    });

    socket.on('join-tenant', (tenantId: string) => {
      if (!tenantId) return;
      socket.join(tenantRoom(tenantId));
    });

    socket.on('join-branch', (branchId: string) => {
      if (!branchId) return;
      socket.join(branchRoom(branchId));
    });
  });

  return io;
}

export function getIO(): SocketServer | null {
  return io;
}

export type PendingSaleWsPayload = {
  tenant_id?: string;
  branch_id?: string;
  sale_id: string;
  order_number: string;
  customer_phone: string;
  customer_name?: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  total: number;
  payment_method: string;
  shipping_address?: string;
  created_at: string;
};

export function notifyPendingSale(saleData: PendingSaleWsPayload): void {
  if (!io) return;
  const payload = { ...saleData, timestamp: Date.now() };

  io.to('admins').emit('new-pending-sale', payload);
  if (saleData.tenant_id) io.to(tenantRoom(saleData.tenant_id)).emit('new-pending-sale', payload);
  if (saleData.branch_id) io.to(branchRoom(saleData.branch_id)).emit('new-pending-sale', payload);
}

export function notifyInventoryUpdate(data: {
  tenant_id?: string;
  branch_id?: string;
  variant_id: string;
  product_name: string;
  old_stock: number;
  new_stock: number;
}): void {
  if (!io) return;
  const payload = { ...data, timestamp: Date.now() };

  io.to('admins').emit('inventory-updated', payload);
  if (data.tenant_id) io.to(tenantRoom(data.tenant_id)).emit('inventory-updated', payload);
  if (data.branch_id) io.to(branchRoom(data.branch_id)).emit('inventory-updated', payload);

  if (data.new_stock <= 5 && data.new_stock > 0) {
    const low = { variant_id: data.variant_id, product_name: data.product_name, stock: data.new_stock, timestamp: Date.now() };
    io.to('admins').emit('stock-low', low);
    if (data.tenant_id) io.to(tenantRoom(data.tenant_id)).emit('stock-low', low);
    if (data.branch_id) io.to(branchRoom(data.branch_id)).emit('stock-low', low);
  }
}

export function notifySaleConfirmed(data: {
  tenant_id?: string;
  branch_id?: string;
  pending_sale_id: string;
  sale_id: string;
  order_number: string;
  confirmed_by?: string;
}): void {
  if (!io) return;
  const payload = { ...data, timestamp: Date.now() };
  io.to('admins').emit('sale-confirmed', payload);
  if (data.tenant_id) io.to(tenantRoom(data.tenant_id)).emit('sale-confirmed', payload);
  if (data.branch_id) io.to(branchRoom(data.branch_id)).emit('sale-confirmed', payload);
}

export function notifySaleCancelled(data: {
  tenant_id?: string;
  branch_id?: string;
  pending_sale_id: string;
  order_number: string;
  reason?: string;
}): void {
  if (!io) return;
  const payload = { ...data, timestamp: Date.now() };
  io.to('admins').emit('sale-cancelled', payload);
  if (data.tenant_id) io.to(tenantRoom(data.tenant_id)).emit('sale-cancelled', payload);
  if (data.branch_id) io.to(branchRoom(data.branch_id)).emit('sale-cancelled', payload);
}

export function notifyProductCreated(tenantId: string, data: { product_id: string; name: string }): void {
  if (!io) return;
  const payload = { ...data, tenant_id: tenantId, timestamp: Date.now() };
  io.to('admins').emit('product-created', payload);
  io.to(tenantRoom(tenantId)).emit('product-created', payload);
}

export const wsServer = {
  initWebSocketServer,
  getIO,
  notifyPendingSale,
  notifyInventoryUpdate,
  notifySaleConfirmed,
  notifySaleCancelled,
  notifyProductCreated,
};

export default wsServer;

