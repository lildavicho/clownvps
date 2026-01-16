/**
 * Upload Routes
 * Handles image uploads to ImageKit
 */

import { Router, type NextFunction, type Request, type Response, type Router as ExpressRouter } from 'express';
import multer from 'multer';
import { uploadImage, deleteImage } from '../services/imagekitService.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';

const router: ExpressRouter = Router();

// Configurar multer
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB max
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Only images are allowed (JPEG, PNG, WebP)'));
        }
    }
});

// POST /api/upload/product-image
router.post(
    '/product-image',
    tenantAuth,
    authorize('create_products'),
    upload.single('image'),
    async (req: Request, res: Response, _next: NextFunction) => {
        try {
            if (!req.file) {
                res.status(400).json({ error: 'No image file provided' });
                return;
            }

            console.log('[Upload] Uploading image to ImageKit:', {
                filename: req.file.originalname,
                size: `${(req.file.size / 1024).toFixed(2)} KB`,
                mimetype: req.file.mimetype,
                tenant: req.tenant_id ?? null,
            });

            const result = await uploadImage(
                req.file.buffer,
                req.file.originalname,
                'products'
            );

            res.json({
                success: true,
                url: result.url,
                fileId: result.fileId
            });

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            console.error('[Upload] Error uploading image:', message);
            res.status(500).json({
                error: 'Failed to upload image',
                message,
            });
        }
    }
);

// DELETE /api/upload/product-image/:fileId
router.delete(
    '/product-image/:fileId',
    tenantAuth,
    authorize('delete_products'),
    async (req: Request, res: Response, _next: NextFunction) => {
        try {
            const { fileId } = req.params;

            console.log('[Upload] Deleting image from ImageKit:', fileId);

            await deleteImage(fileId);

            res.json({
                success: true,
                message: 'Image deleted successfully'
            });

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            console.error('[Upload] Error deleting image:', message);
            res.status(500).json({
                error: 'Failed to delete image',
                message,
            });
        }
    }
);

// GET /api/upload/health
router.get('/health', (_req: Request, res: Response) => {
    const hasConfig = !!(
        process.env.IMAGEKIT_PUBLIC_KEY &&
        process.env.IMAGEKIT_PRIVATE_KEY &&
        process.env.IMAGEKIT_URL_ENDPOINT
    );

    res.json({
        service: 'ImageKit',
        configured: hasConfig,
        endpoint: process.env.IMAGEKIT_URL_ENDPOINT || 'not configured',
    });
});

export default router;
