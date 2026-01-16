/**
 * ClownVPS API Server
 * REST API for Neon PostgreSQL + WebSockets
 */

import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors, { type CorsOptions } from 'cors';
import { createServer } from 'http';
import admin from 'firebase-admin';

import { testConnection } from './config/database.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { initWebSocketServer } from './websockets/syncServer.js';
import { initFirebaseAdmin } from './services/notificationService.js';

// Routes
import authRouter from './routes/auth.js';
import productsRouter from './routes/products.js';
import categoriesRouter from './routes/categories.js';
import branchesRouter from './routes/branches.js';
import inventoryRouter from './routes/inventory.js';
import inventoryMovementsRouter from './routes/inventoryMovements.js';
import salesRouter from './routes/sales.js';
import reportsRouter from './routes/reports.js';
import pendingSalesRouter from './routes/pendingSales.js';
import customersRouter from './routes/customers.js';
import usersRouter from './routes/users.js';
import devicesRouter from './routes/devices.js';
import uploadRouter from './routes/upload.js';
import { isImageKitConfigured } from './services/imagekitService.js';

const app: express.Express = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// =============================================================================
// MIDDLEWARE
// =============================================================================

const DEFAULT_CORS_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://localhost',
    'capacitor://localhost',
    'ionic://localhost',
];

function parseCorsOrigins(value: string | undefined): string[] | null {
    const raw = value?.trim();
    if (!raw) return null;
    if (raw === '*') return ['*'];
    return raw
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
}

const configuredOrigins = parseCorsOrigins(process.env.CORS_ORIGINS) ?? DEFAULT_CORS_ORIGINS;
const allowAllOrigins = configuredOrigins.includes('*');
const originAllowlist = new Set(configuredOrigins.filter((o) => o !== '*'));

function isAllowedOrigin(origin: string): boolean {
    if (allowAllOrigins) return true;
    if (originAllowlist.has(origin)) return true;

    if (NODE_ENV !== 'production') {
        if (/^http:\/\/localhost(?::\d+)?$/.test(origin)) return true;
        if (/^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(origin)) return true;
        if (origin === 'capacitor://localhost' || origin === 'ionic://localhost') return true;
    }

    return false;
}

const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
        // Allow non-browser clients (no Origin) and file:// (Origin: null).
        if (!origin || origin === 'null') {
            callback(null, true);
            return;
        }

        if (isAllowedOrigin(origin)) {
            callback(null, true);
            return;
        }

        callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-ID', 'X-Branch-ID', 'X-API-Key'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Parse JSON bodies
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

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

    res.status(dbConnected ? 200 : 503).json({
        status: dbConnected ? 'healthy' : 'unhealthy',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        database: dbConnected ? 'connected' : 'disconnected',
        environment: process.env.NODE_ENV || 'development',
        websocket: 'enabled',
    });
});

// Public routes
app.use('/api/auth', authRouter);

// API routes
app.use('/api/products', productsRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/branches', branchesRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/inventory/movements', inventoryMovementsRouter);
app.use('/api/sales', salesRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/pending-sales', pendingSalesRouter);
app.use('/api/customers', customersRouter);
app.use('/api/users', usersRouter);
app.use('/api/admin', devicesRouter);
app.use('/api/upload', uploadRouter);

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
            customers: 'GET /api/customers',
            users: 'GET /api/users',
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

        // Initialize Firebase Admin (never blocks server startup)
        try {
            await initFirebaseAdmin();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            console.warn('[Server] Firebase disabled:', message);
        }

        // Initialize WebSocket server
        const io = initWebSocketServer(httpServer);
        console.log('[Server] WebSocket server initialized');

        // Start listening (use httpServer instead of app.listen for Socket.IO)
        httpServer.listen(PORT, () => {
            console.log('');
            console.log('============================================================');
            console.log('ClownVPS API Server');
            console.log('============================================================');
            console.log('');
            console.log(`URL:          http://localhost:${PORT}`);
            console.log(`Health:       http://localhost:${PORT}/health`);
            console.log(`Login:        POST http://localhost:${PORT}/api/auth/login`);
            console.log(`Environment:  ${NODE_ENV}`);
            console.log(`Database:     ${dbConnected ? 'connected' : 'disconnected'}`);
            console.log('WebSocket:    enabled');
            console.log(`Firebase:     ${admin.apps.length > 0 ? 'configured' : 'disabled'}`);
            console.log(`ImageKit:     ${isImageKitConfigured() ? 'configured' : 'not configured'}`);
            console.log('');
        });
    } catch (error) {
        console.error('[Server] Failed to start:', error);
        process.exit(1);
    }
}

startServer();

export default app;
