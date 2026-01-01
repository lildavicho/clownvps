/**
 * Admin Devices Routes
 * Registration of devices for FCM push notifications
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { notificationService } from '../services/notificationService.js';
import { z } from 'zod';
import { tenantAuth } from '../middleware/tenantAuth.js';

const router: Router = Router();

const DEVICES_API_KEY = process.env.DEVICES_API_KEY || process.env.AUTHENTICATION_API_KEY || null;

// Validation schema
const registerDeviceSchema = z.object({
    fcm_token: z.string().min(1, 'FCM token is required'),
    device_name: z.string().optional(),
    platform: z.enum(['desktop', 'web', 'mobile']).optional(),
    admin_id: z.string().uuid().optional(),
    tenant_id: z.string().uuid().optional(),
});

/**
 * POST /api/admin/register-device
 * Register a device for push notifications
 */
router.post('/register-device', tenantAuth, asyncHandler(async (req: Request, res: Response) => {
    const validation = registerDeviceSchema.safeParse(req.body);

    if (!validation.success) {
        res.status(400).json({
            success: false,
            error: 'Validation failed',
            details: validation.error.flatten(),
        });
        return;
    }

    const { fcm_token, device_name, platform, admin_id } = validation.data;

    const deviceId = await notificationService.registerDevice(
        req.tenant_id ?? null,
        fcm_token,
        device_name,
        platform,
        admin_id
    );

    console.log(`📱 [Devices] Registered device: ${deviceId}`);

    res.json({
        success: true,
        device_id: deviceId,
        message: 'Device registered for push notifications',
    });
}));

/**
 * POST /api/admin/register-device-public
 * Server-to-server registration (API key) with explicit tenant_id.
 */
router.post('/register-device-public', asyncHandler(async (req: Request, res: Response) => {
    if (DEVICES_API_KEY) {
        const provided = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'] : null;
        if (provided !== DEVICES_API_KEY) {
            res.status(401).json({ success: false, error: 'Unauthorized' });
            return;
        }
    }

    const validation = registerDeviceSchema.safeParse(req.body);

    if (!validation.success) {
        res.status(400).json({
            success: false,
            error: 'Validation failed',
            details: validation.error.flatten(),
        });
        return;
    }

    const { tenant_id, fcm_token, device_name, platform, admin_id } = validation.data;
    if (!tenant_id) {
        res.status(400).json({ success: false, error: 'tenant_id is required' });
        return;
    }

    const deviceId = await notificationService.registerDevice(
        tenant_id,
        fcm_token,
        device_name,
        platform,
        admin_id
    );

    res.json({
        success: true,
        device_id: deviceId,
        message: 'Device registered for push notifications',
    });
}));

/**
 * POST /api/admin/unregister-device
 * Unregister a device from push notifications
 */
router.post('/unregister-device', asyncHandler(async (req: Request, res: Response) => {
    const { fcm_token } = req.body;

    if (!fcm_token) {
        res.status(400).json({
            success: false,
            error: 'FCM token is required',
        });
        return;
    }

    const { pool } = await import('../config/database.js');
    await pool.query('DELETE FROM admin_devices WHERE fcm_token = $1', [fcm_token]);

    res.json({
        success: true,
        message: 'Device unregistered',
    });
}));

/**
 * POST /api/admin/update-activity
 * Update device last_active timestamp
 */
router.post('/update-activity', asyncHandler(async (req: Request, res: Response) => {
    const { fcm_token } = req.body;

    if (!fcm_token) {
        res.status(400).json({
            success: false,
            error: 'FCM token is required',
        });
        return;
    }

    const { pool } = await import('../config/database.js');
    await pool.query(
        'UPDATE admin_devices SET last_active = NOW() WHERE fcm_token = $1',
        [fcm_token]
    );

    res.json({ success: true });
}));

export default router;
