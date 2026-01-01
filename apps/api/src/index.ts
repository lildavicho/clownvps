/**
 * ClownVPS API Server
 * REST API for Neon PostgreSQL + WebSockets
 */

import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { createServer } from 'http';

import { testConnection } from './config/database.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { initWebSocketServer } from './websockets/syncServer.js';
import { initFirebaseAdmin } from './services/notificationService.js';

// Routes
import authRouter from './routes/auth.js';
import productsRouter from './routes/products.js';
import inventoryRouter from './routes/inventory.js';
import salesRouter from './routes/sales.js';
import reportsRouter from './routes/reports.js';
import pendingSalesRouter from './routes/pendingSales.js';
import devicesRouter from './routes/devices.js';

const app: express.Express = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3000;

// =============================================================================
// MIDDLEWARE
// =============================================================================

// CORS - Allow all origins for development
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-ID', 'X-Branch-ID', 'X-API-Key'],
}));

// Parse JSON bodies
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

// Public routes
app.use('/api/auth', authRouter);

// Health check
app.get('/health', async (req: Request, res: Response) => {
    const dbConnected = await testConnection();

    res.status(dbConnected ? 200 : 503).json({
        status: dbConnected ? 'healthy' : 'unhealthy',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        database: dbConnected ? 'connected' : 'disconnected',
        environment: process.env.NODE_ENV || 'development',
        websocket: 'enabled',
    });
});

// API routes
app.use('/api/products', productsRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/sales', salesRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/pending-sales', pendingSalesRouter);
app.use('/api/admin', devicesRouter);

// Root endpoint
app.get('/', (req: Request, res: Response) => {
    res.json({
        name: '@clownvaps/api',
        version: '1.0.0',
        description: 'REST API for ClownVPS POS System',
        endpoints: {
            health: 'GET /health',
            authLogin: 'POST /api/auth/login',
            products: 'GET /api/products',
            inventory: 'GET /api/inventory',
            sales: 'POST /api/sales',
            pendingSales: 'GET /api/pending-sales',
            registerDevice: 'POST /api/admin/register-device',
            reports: 'GET /api/reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD',
        },
        websocket: 'Socket.IO enabled on same port',
        documentation: 'See README.md for full API documentation',
    });
});

// =============================================================================
// ERROR HANDLING
// =============================================================================

// 404 handler
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

// =============================================================================
// START SERVER
// =============================================================================

async function startServer() {
    try {
        // Test database connection
        console.log('[Server] Testing database connection...');
        const dbConnected = await testConnection();

        if (!dbConnected) {
            console.error('[Server] WARNING: Could not connect to database');
            console.error('[Server] Check DATABASE_URL environment variable');
        }

        // Initialize Firebase Admin
        await initFirebaseAdmin();

        // Initialize WebSocket server
        const io = initWebSocketServer(httpServer);
        console.log('[Server] WebSocket server initialized');

        // Start listening (use httpServer instead of app.listen for Socket.IO)
        httpServer.listen(PORT, () => {
            console.log('');
            console.log('═══════════════════════════════════════════════════════');
            console.log(`  🚀 ClownVPS API Server`);
            console.log('═══════════════════════════════════════════════════════');
            console.log(`  Port:        ${PORT}`);
            console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
            console.log(`  Database:    ${dbConnected ? '✅ Connected' : '❌ Disconnected'}`);
            console.log(`  WebSocket:   ✅ Enabled`);
            console.log(`  Firebase:    ✅ Initialized`);
            console.log(`  Health:      http://localhost:${PORT}/health`);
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
