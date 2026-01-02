/**
 * Firebase Admin Notification Service
 * Sends push notifications to admin devices via FCM
 */

import admin from 'firebase-admin';
import { getMessaging } from 'firebase-admin/messaging';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool } from '../config/database.js';

type ServiceAccountLike = {
    project_id?: unknown;
    client_email?: unknown;
    private_key?: unknown;
    projectId?: unknown;
    clientEmail?: unknown;
    privateKey?: unknown;
};

function toNonEmptyString(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}

function normalizePrivateKey(value: unknown): string | undefined {
    const raw = toNonEmptyString(value);
    if (!raw) return undefined;

    let privateKey = raw;

    if (
        (privateKey.startsWith('"') && privateKey.endsWith('"')) ||
        (privateKey.startsWith("'") && privateKey.endsWith("'"))
    ) {
        privateKey = privateKey.slice(1, -1);
    }

    privateKey = privateKey.replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
    return privateKey.length > 0 ? privateKey : undefined;
}

function getPrivateKeyIssue(privateKey: string): string | undefined {
    if (privateKey.includes('\\n')) return 'contains literal \\\\n (needs replacement)';
    if (!privateKey.includes('BEGIN PRIVATE KEY')) return 'missing \"BEGIN PRIVATE KEY\" header';
    if (!privateKey.includes('END PRIVATE KEY')) return 'missing \"END PRIVATE KEY\" footer';
    return undefined;
}

function getApiRoot(): string {
    const moduleDir = path.dirname(fileURLToPath(import.meta.url));
    return path.resolve(moduleDir, '../..');
}

function loadServiceAccountFromFile(credentialsPath: string): admin.ServiceAccount | undefined {
    if (!fs.existsSync(credentialsPath)) return undefined;

    try {
        const parsed = JSON.parse(fs.readFileSync(credentialsPath, 'utf8')) as ServiceAccountLike;

        const projectId = toNonEmptyString(parsed.projectId ?? parsed.project_id);
        const clientEmail = toNonEmptyString(parsed.clientEmail ?? parsed.client_email);
        const privateKey = normalizePrivateKey(parsed.privateKey ?? parsed.private_key);

        if (!projectId || !clientEmail || !privateKey) {
            const missing = [
                !projectId ? 'project_id' : null,
                !clientEmail ? 'client_email' : null,
                !privateKey ? 'private_key' : null,
            ]
                .filter(Boolean)
                .join(', ');
            console.warn(`[Firebase] ⚠️ Credentials file is missing required fields: ${missing}`);
            return undefined;
        }

        const keyIssue = getPrivateKeyIssue(privateKey);
        if (keyIssue) {
            console.warn(`[Firebase] ⚠️ Credentials file has an invalid private key (${keyIssue}).`);
            return undefined;
        }

        return { projectId, clientEmail, privateKey };
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn('[Firebase] ⚠️ Failed to read credentials file:', message);
        return undefined;
    }
}

function loadServiceAccountFromEnv(): admin.ServiceAccount | undefined {
    const projectId = toNonEmptyString(process.env.FIREBASE_PROJECT_ID);
    const clientEmail = toNonEmptyString(process.env.FIREBASE_CLIENT_EMAIL);
    const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

    if (!projectId || !clientEmail || !privateKey) return undefined;

    const keyIssue = getPrivateKeyIssue(privateKey);
    if (keyIssue) {
        console.warn(`[Firebase] ⚠️ Environment private key looks invalid (${keyIssue}).`);
        return undefined;
    }

    return { projectId, clientEmail, privateKey };
}

/**
 * Initialize Firebase Admin SDK
 */
export async function initFirebaseAdmin(): Promise<void> {
    try {
        if (admin.apps.length > 0) {
            console.log('[Firebase] ✅ Already initialized');
            return;
        }

        const apiRoot = getApiRoot();

        const defaultCredentialsPath = path.join(apiRoot, 'firebase-credentials.json');
        const explicitCredentialsPath =
            toNonEmptyString(process.env.FIREBASE_SERVICE_ACCOUNT_PATH) ??
            toNonEmptyString(process.env.GOOGLE_APPLICATION_CREDENTIALS);

        let serviceAccount: admin.ServiceAccount | undefined;

        if (fs.existsSync(defaultCredentialsPath)) {
            console.log('[Firebase] 📁 Reading credentials from file:', defaultCredentialsPath);
            serviceAccount = loadServiceAccountFromFile(defaultCredentialsPath);
        }

        if (!serviceAccount && explicitCredentialsPath) {
            const resolvedPath = path.isAbsolute(explicitCredentialsPath)
                ? explicitCredentialsPath
                : path.resolve(apiRoot, explicitCredentialsPath);

            if (fs.existsSync(resolvedPath)) {
                console.log('[Firebase] 📁 Reading credentials from file:', resolvedPath);
                serviceAccount = loadServiceAccountFromFile(resolvedPath);
            } else {
                console.warn('[Firebase] ⚠️ Credentials path not found:', resolvedPath);
            }
        }

        if (!serviceAccount) {
            if (process.env.FIREBASE_PRIVATE_KEY && !process.env.FIREBASE_PRIVATE_KEY.includes('END PRIVATE KEY')) {
                console.warn(
                    '[Firebase] ⚠️ `FIREBASE_PRIVATE_KEY` seems truncated (missing `END PRIVATE KEY`). Use a JSON key file or fix env vars.'
                );
            }

            const envAccount = loadServiceAccountFromEnv();
            if (envAccount) {
                console.log('[Firebase] 📝 Reading credentials from environment variables');
                serviceAccount = envAccount;
            }
        }

        if (!serviceAccount) {
            console.warn('[Firebase] ⚠️ No credentials found. Push notifications will be disabled.');
            console.warn(
                '[Firebase] Add `apps/api/firebase-credentials.json` or set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.'
            );
            return;
        }

        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
        });

        console.log('[Firebase] ✅ Initialized');
        console.log('[Firebase] 🎉 Firebase Admin SDK initialized successfully');
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.error('[Firebase] ❌ Failed to initialize:', message);

        if (message.includes('Invalid PEM formatted message')) {
            console.error(
                '[Firebase] 🔎 Private key must be the full PEM (BEGIN/END lines) with real newlines (or `\\\\n` that get converted).'
            );
        }

        console.warn('[Firebase] ⚠️ Continuing without Firebase. Push notifications disabled.');
    }
}

interface NotificationData {
    title: string;
    body: string;
    data?: Record<string, string>;
    icon?: string;
}

/**
 * Send push notification to a specific FCM token
 */
export async function sendPushNotification(token: string, notification: NotificationData): Promise<boolean> {
    if (admin.apps.length === 0) {
        console.warn('[Firebase] ⚠️ Push notification skipped: Firebase not initialized');
        return false;
    }

    try {
        const message: admin.messaging.Message = {
            token,
            notification: {
                title: notification.title,
                body: notification.body,
            },
            data: notification.data || {},
            webpush: {
                notification: {
                    icon: notification.icon || '/logo.png',
                    badge: '/badge.png',
                    vibrate: [200, 100, 200],
                    requireInteraction: true,
                },
                fcmOptions: {
                    link: '/pending-sales',
                },
            },
        };

        const messageId = await getMessaging().send(message);
        console.log(`[Firebase] ✅ Notification sent: ${messageId} (${token.substring(0, 20)}...)`);
        return true;
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('[Firebase] ❌ Failed to send notification:', errorMessage);

        // Handle invalid token - remove from database
        if (errorMessage.includes('not-registered') || errorMessage.includes('invalid-registration-token')) {
            await removeInvalidToken(token);
        }

        return false;
    }
}

/**
 * Remove invalid FCM token from database
 */
async function removeInvalidToken(token: string): Promise<void> {
    try {
        await pool.query('DELETE FROM admin_devices WHERE fcm_token = $1', [token]);
        console.log('[Firebase] ✅ Removed invalid token from database');
    } catch (error) {
        console.error('[Firebase] ❌ Error removing invalid token:', error);
    }
}

/**
 * Get all registered admin FCM tokens
 */
export async function getAdminTokens(): Promise<string[]> {
    try {
        const result = await pool.query<{ fcm_token: string }>(
            'SELECT fcm_token FROM admin_devices ORDER BY last_active DESC'
        );
        return result.rows.map(row => row.fcm_token);
    } catch (error) {
        console.error('[Firebase] ❌ Error getting admin tokens:', error);
        return [];
    }
}

export async function getAdminTokensByTenant(tenantId: string): Promise<string[]> {
    try {
        const result = await pool.query<{ fcm_token: string }>(
            'SELECT fcm_token FROM admin_devices WHERE tenant_id = $1 ORDER BY last_active DESC',
            [tenantId]
        );
        return result.rows.map(row => row.fcm_token);
    } catch (error) {
        // Backwards compatibility if tenant_id column doesn't exist yet
        console.error('[Firebase] ❌ Error getting admin tokens for tenant, falling back:', error);
        return getAdminTokens();
    }
}

interface PendingSaleNotification {
    sale_id: string;
    order_number: string;
    customer_phone: string;
    total: number;
    items: Array<{ name: string; quantity: number }>;
}

/**
 * Notify all admins about a new pending sale
 */
export async function notifyNewPendingSale(saleData: PendingSaleNotification): Promise<void> {
    const tokens = await getAdminTokens();

    if (tokens.length === 0) {
        console.log('[Firebase] ℹ️ No admin devices registered for notifications');
        return;
    }

    const itemsSummary = saleData.items.map(item => `${item.quantity}x ${item.name}`).join(', ');

    const notification: NotificationData = {
        title: 'Nueva venta pendiente',
        body: `${saleData.customer_phone} - $${saleData.total.toFixed(2)}`,
        data: {
            type: 'PENDING_SALE',
            sale_id: saleData.sale_id,
            order_number: saleData.order_number,
            customer_phone: saleData.customer_phone,
            total: saleData.total.toString(),
            items: itemsSummary,
        },
    };

    const results = await Promise.allSettled(tokens.map(token => sendPushNotification(token, notification)));

    const successful = results.filter(r => r.status === 'fulfilled' && r.value).length;
    console.log(`[Firebase] ✅ Sent ${successful}/${tokens.length} notifications for order ${saleData.order_number}`);
}

export async function notifyNewPendingSaleForTenant(tenantId: string, saleData: PendingSaleNotification): Promise<void> {
    const tokens = await getAdminTokensByTenant(tenantId);

    if (tokens.length === 0) {
        console.log('[Firebase] ℹ️ No admin devices registered for notifications');
        return;
    }

    const itemsSummary = saleData.items.map(item => `${item.quantity}x ${item.name}`).join(', ');

    const notification: NotificationData = {
        title: 'Nueva venta pendiente',
        body: `${saleData.customer_phone} - $${saleData.total.toFixed(2)}`,
        data: {
            type: 'PENDING_SALE',
            sale_id: saleData.sale_id,
            order_number: saleData.order_number,
            customer_phone: saleData.customer_phone,
            total: saleData.total.toString(),
            items: itemsSummary,
        },
    };

    const results = await Promise.allSettled(tokens.map(token => sendPushNotification(token, notification)));
    const successful = results.filter(r => r.status === 'fulfilled' && r.value).length;
    console.log(`[Firebase] ✅ Sent ${successful}/${tokens.length} notifications for order ${saleData.order_number}`);
}

/**
 * Notify admins about low inventory
 */
export async function notifyInventoryLow(variantId: string, productName: string, stock: number): Promise<void> {
    const tokens = await getAdminTokens();

    if (tokens.length === 0) return;

    const notification: NotificationData = {
        title: 'Stock bajo',
        body: `${productName}: Solo quedan ${stock} unidades`,
        data: {
            type: 'LOW_STOCK',
            variant_id: variantId,
            stock: stock.toString(),
        },
    };

    await Promise.allSettled(tokens.map(token => sendPushNotification(token, notification)));
}

/**
 * Register a new admin device for push notifications
 */
export async function registerDevice(
    tenantId: string | null,
    fcmToken: string,
    deviceName?: string,
    platform?: string,
    adminId?: string
): Promise<string> {
    try {
        const result = await pool.query<{ id: string }>(
            `INSERT INTO admin_devices (tenant_id, fcm_token, device_name, platform, admin_id, last_active)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (fcm_token)
       DO UPDATE SET last_active = NOW(),
         tenant_id = COALESCE($1, admin_devices.tenant_id),
         device_name = COALESCE($3, admin_devices.device_name),
         platform = COALESCE($4, admin_devices.platform)
       RETURNING id`,
            [tenantId, fcmToken, deviceName || null, platform || 'desktop', adminId || null]
        );

        console.log(`[Firebase] ✅ Device registered: ${result.rows[0].id}`);
        return result.rows[0].id;
    } catch (error) {
        console.error('[Firebase] ❌ Error registering device:', error);
        throw error;
    }
}

export const notificationService = {
    initFirebaseAdmin,
    sendPushNotification,
    notifyNewPendingSale,
    notifyNewPendingSaleForTenant,
    notifyInventoryLow,
    getAdminTokens,
    getAdminTokensByTenant,
    registerDevice,
};

export default notificationService;
