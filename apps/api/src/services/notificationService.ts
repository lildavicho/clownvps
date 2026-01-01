/**
 * Firebase Admin Notification Service
 * Sends push notifications to admin devices via FCM
 */

import admin from 'firebase-admin';
import { pool } from '../config/database.js';

// Firebase configuration from environment
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'clownvps-306ab';
const FIREBASE_CLIENT_EMAIL = process.env.FIREBASE_CLIENT_EMAIL || '';
const FIREBASE_PRIVATE_KEY = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') || '';

let firebaseInitialized = false;

/**
 * Initialize Firebase Admin SDK
 */
export async function initFirebaseAdmin(): Promise<void> {
    if (firebaseInitialized) return;

    try {
        if (!FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
            console.warn('⚠️ [Firebase] Missing credentials, push notifications disabled');
            return;
        }

        admin.initializeApp({
            credential: admin.credential.cert({
                projectId: FIREBASE_PROJECT_ID,
                clientEmail: FIREBASE_CLIENT_EMAIL,
                privateKey: FIREBASE_PRIVATE_KEY,
            }),
        });

        firebaseInitialized = true;
        console.log('✅ [Firebase] Admin SDK initialized');
    } catch (error) {
        console.error('❌ [Firebase] Failed to initialize:', error);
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
export async function sendPushNotification(
    token: string,
    notification: NotificationData
): Promise<boolean> {
    if (!firebaseInitialized) {
        console.warn('[Firebase] Not initialized, skipping notification');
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

        await admin.messaging().send(message);
        console.log(`✅ [Firebase] Notification sent to ${token.substring(0, 20)}...`);
        return true;
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error(`❌ [Firebase] Failed to send notification:`, errorMessage);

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
        console.log(`🗑️ [Firebase] Removed invalid token from database`);
    } catch (error) {
        console.error('[Firebase] Error removing invalid token:', error);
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
        console.error('[Firebase] Error getting admin tokens:', error);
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
        console.error('[Firebase] Error getting admin tokens for tenant, falling back:', error);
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
        console.log('[Firebase] No admin devices registered for notifications');
        return;
    }

    const itemsSummary = saleData.items
        .map(item => `${item.quantity}x ${item.name}`)
        .join(', ');

    const notification: NotificationData = {
        title: '🔔 Nueva Venta Pendiente',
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

    const results = await Promise.allSettled(
        tokens.map(token => sendPushNotification(token, notification))
    );

    const successful = results.filter(r => r.status === 'fulfilled' && r.value).length;
    console.log(`📬 [Firebase] Sent ${successful}/${tokens.length} notifications for order ${saleData.order_number}`);
}

export async function notifyNewPendingSaleForTenant(tenantId: string, saleData: PendingSaleNotification): Promise<void> {
    const tokens = await getAdminTokensByTenant(tenantId);

    if (tokens.length === 0) {
        console.log('[Firebase] No admin devices registered for notifications');
        return;
    }

    const itemsSummary = saleData.items
        .map(item => `${item.quantity}x ${item.name}`)
        .join(', ');

    const notification: NotificationData = {
        title: '📬 Nueva Venta Pendiente',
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
    console.log(`📬 [Firebase] Sent ${successful}/${tokens.length} notifications for order ${saleData.order_number}`);
}

/**
 * Notify admins about low inventory
 */
export async function notifyInventoryLow(
    variantId: string,
    productName: string,
    stock: number
): Promise<void> {
    const tokens = await getAdminTokens();

    if (tokens.length === 0) return;

    const notification: NotificationData = {
        title: '⚠️ Stock Bajo',
        body: `${productName}: Solo quedan ${stock} unidades`,
        data: {
            type: 'LOW_STOCK',
            variant_id: variantId,
            stock: stock.toString(),
        },
    };

    await Promise.allSettled(
        tokens.map(token => sendPushNotification(token, notification))
    );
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

        console.log(`✅ [Firebase] Device registered: ${result.rows[0].id}`);
        return result.rows[0].id;
    } catch (error) {
        console.error('[Firebase] Error registering device:', error);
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
