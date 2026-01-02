/**
 * Upload Routes
 * Handles image uploads to ImageKit
 */

import { Router, Request, Response } from 'express';
import multer, { FileFilterCallback } from 'multer';
import { uploadImage, deleteImage } from '../services/imagekitService.js';

const router = Router();

// Configure multer for memory storage
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB max
    },
    fileFilter: (
        _req: Request,
        file: Express.Multer.File,
        cb: FileFilterCallback
    ) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg', 'image/gif'];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Solo se permiten imágenes (JPEG, PNG, WebP, GIF)'));
        }
    },
});

/**
 * POST /api/upload/product-image
 * Upload a product image to ImageKit
 */
router.post('/product-image', upload.single('image'), async (req: Request, res: Response) => {
    try {
        const file = req.file as Express.Multer.File | undefined;

        if (!file) {
            res.status(400).json({
                success: false,
                error: 'No se proporcionó ninguna imagen',
            });
            return;
        }

        console.log('[Upload] 📤 Uploading product image:', {
            filename: file.originalname,
            size: `${(file.size / 1024).toFixed(2)} KB`,
            mimetype: file.mimetype,
        });

        const result = await uploadImage(
            file.buffer,
            file.originalname,
            'products'
        );

        console.log('[Upload] ✅ Image uploaded successfully:', result.url);

        res.json({
            success: true,
            url: result.url,
            fileId: result.fileId,
            thumbnailUrl: result.thumbnailUrl,
            name: result.name,
            size: result.size,
        });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Error desconocido';
        console.error('[Upload] ❌ Failed to upload image:', message);

        res.status(500).json({
            success: false,
            error: 'Error al subir la imagen',
            message,
        });
    }
});

/**
 * DELETE /api/upload/product-image/:fileId
 * Delete a product image from ImageKit
 */
router.delete('/product-image/:fileId', async (req: Request, res: Response) => {
    try {
        const { fileId } = req.params;

        if (!fileId) {
            res.status(400).json({
                success: false,
                error: 'Se requiere el ID del archivo',
            });
            return;
        }

        console.log('[Upload] 🗑️ Deleting product image:', fileId);

        await deleteImage(fileId);

        console.log('[Upload] ✅ Image deleted successfully');

        res.json({
            success: true,
            message: 'Imagen eliminada correctamente',
        });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Error desconocido';
        console.error('[Upload] ❌ Failed to delete image:', message);

        res.status(500).json({
            success: false,
            error: 'Error al eliminar la imagen',
            message,
        });
    }
});

/**
 * GET /api/upload/health
 * Check if ImageKit is configured
 */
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
