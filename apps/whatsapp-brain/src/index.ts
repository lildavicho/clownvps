/**
 * WhatsApp Brain Server
 * AI-powered WhatsApp bot for ClownVPS
 */

import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer } from 'http';
import { Server as SocketIO, type Socket } from 'socket.io';

import { testConnection } from './config/database.js';
import * as evolutionService from './services/evolutionService.js';
import { conversationManager } from './state/conversationManager.js';
import whatsappWebhook from './webhooks/whatsapp.js';

const app: express.Express = express();
const httpServer = createServer(app);

const DEFAULT_PORT = 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';
const requestedPortRaw = process.env.PORT;
const requestedPort = requestedPortRaw ? Number.parseInt(requestedPortRaw, 10) : DEFAULT_PORT;
const START_PORT = Number.isFinite(requestedPort) ? requestedPort : DEFAULT_PORT;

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
app.use(
    express.json({
        limit: '10mb',
        verify: (req, _res, buf) => {
            (req as unknown as { rawBody?: Buffer }).rawBody = buf;
        },
    })
);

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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
    console.error('[Error]', error);
    res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: NODE_ENV === 'development' ? error.message : undefined,
    });
});

// =============================================================================
// START SERVER
// =============================================================================

function listenOnAvailablePort(startPort: number, maxAttempts: number): Promise<number> {
    return new Promise((resolve, reject) => {
        let currentPort = startPort;
        let attempts = 0;

        const tryListen = () => {
            attempts += 1;

            const onError = (err: NodeJS.ErrnoException) => {
                if (err.code === 'EADDRINUSE' && attempts < maxAttempts) {
                    console.warn(`[Server] Port ${currentPort} is in use, trying ${currentPort + 1}...`);
                    currentPort += 1;
                    tryListen();
                    return;
                }

                reject(err);
            };

            httpServer.once('error', onError);
            httpServer.listen(currentPort, () => {
                httpServer.off('error', onError);
                resolve(currentPort);
            });
        };

        tryListen();
    });
}

async function startServer() {
    try {
        console.log('[Server] Testing database connection...');
        const dbConnected = await testConnection();

        console.log('[Server] Testing Evolution API connection...');
        const evolutionConnected = await evolutionService.checkInstanceStatus();

        const port = await listenOnAvailablePort(START_PORT, 20);

        console.log('');
        console.log('============================================================');
        console.log('ClownVPS WhatsApp Brain');
        console.log('============================================================');
        console.log(`Port:          ${port}`);
        console.log(`Environment:   ${NODE_ENV}`);
        console.log(`Database:      ${dbConnected ? 'connected' : 'disconnected'}`);
        console.log(`Evolution API: ${evolutionConnected ? 'connected' : 'disconnected'}`);
        console.log('Webhook:       POST /webhook/whatsapp');
        console.log(`Health:        http://localhost:${port}/health`);
        console.log('============================================================');
        console.log('');
    } catch (error) {
        console.error('[Server] Failed to start:', error);
        process.exit(1);
    }
}

startServer();

export default app;
