/**
 * WhatsApp Brain Server
 * AI-powered WhatsApp bot for ClownVPS
 */

import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server as SocketIO, type Socket } from 'socket.io';

import { testConnection } from './config/database.js';
import * as evolutionService from './services/evolutionService.js';
import { conversationManager } from './state/conversationManager.js';
import whatsappWebhook from './webhooks/whatsapp.js';

const app: express.Express = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3001;

// Socket.IO for real-time events
export const io = new SocketIO(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// =============================================================================
// MIDDLEWARE
// =============================================================================

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));

// Request logging
app.use((req: Request, res: Response, next: NextFunction) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
});

// =============================================================================
// ROUTES
// =============================================================================

// Health check
app.get('/health', async (req: Request, res: Response) => {
  const dbConnected = await testConnection();
  const evolutionConnected = await evolutionService.checkInstanceStatus();

  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected && evolutionConnected ? 'healthy' : 'degraded',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    services: {
      database: dbConnected ? 'connected' : 'disconnected',
      evolution_api: evolutionConnected ? 'connected' : 'disconnected',
    },
    stats: {
      activeConversations: conversationManager.getActiveCount(),
    },
  });
});

// Webhook routes
app.use('/webhook', whatsappWebhook);

// Root endpoint
app.get('/', (req: Request, res: Response) => {
  res.json({
    name: '@clownvaps/whatsapp-brain',
    version: '1.0.0',
    description: 'WhatsApp AI Agent for ClownVPS',
    endpoints: {
      health: 'GET /health',
      webhook: 'POST /webhook/whatsapp',
    },
    features: [
      'GPT-4o powered responses',
      'Function calling for inventory/sales',
      'Automatic shipping calculation',
      'Transactional sale processing',
    ],
  });
});

// =============================================================================
// SOCKET.IO EVENTS
// =============================================================================

io.on('connection', (socket: Socket) => {
  console.log('[Socket] Client connected:', socket.id);

  socket.on('disconnect', () => {
    console.log('[Socket] Client disconnected:', socket.id);
  });
});

// Emit events when sales are processed
export function emitSaleCreated(sale: { id: string; total: number; phone: string }) {
  io.emit('sale:created', sale);
}

// =============================================================================
// ERROR HANDLING
// =============================================================================

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: `Route ${req.method} ${req.path} not found`,
  });
});

app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('[Error]', error);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? error.message : undefined,
  });
});

// =============================================================================
// START SERVER
// =============================================================================

async function startServer() {
  try {
    console.log('[Server] Testing database connection...');
    const dbConnected = await testConnection();

    console.log('[Server] Testing Evolution API connection...');
    const evolutionConnected = await evolutionService.checkInstanceStatus();

    httpServer.listen(PORT, () => {
      console.log('');
      console.log('═══════════════════════════════════════════════════════');
      console.log(`  🤖 ClownVPS WhatsApp Brain`);
      console.log('═══════════════════════════════════════════════════════');
      console.log(`  Port:          ${PORT}`);
      console.log(`  Environment:   ${process.env.NODE_ENV || 'development'}`);
      console.log(`  Database:      ${dbConnected ? '✅ Connected' : '❌ Disconnected'}`);
      console.log(`  Evolution API: ${evolutionConnected ? '✅ Connected' : '❌ Disconnected'}`);
      console.log(`  Webhook:       POST /webhook/whatsapp`);
      console.log(`  Health:        http://localhost:${PORT}/health`);
      console.log('═══════════════════════════════════════════════════════');
      console.log('');
    });
  } catch (error) {
    console.error('[Server] Failed to start:', error);
    process.exit(1);
  }
}

startServer();

export default app;
