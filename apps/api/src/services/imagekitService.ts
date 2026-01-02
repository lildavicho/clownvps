/**
 * ImageKit Service
 * Handles image uploads, deletions, and URL transformations
 */

import ImageKit from 'imagekit';

// Validate required environment variables
const IMAGEKIT_PUBLIC_KEY = process.env.IMAGEKIT_PUBLIC_KEY;
const IMAGEKIT_PRIVATE_KEY = process.env.IMAGEKIT_PRIVATE_KEY;
const IMAGEKIT_URL_ENDPOINT = process.env.IMAGEKIT_URL_ENDPOINT;

let imagekit: ImageKit | null = null;

function getImageKit(): ImageKit {
    if (!imagekit) {
        if (!IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) {
            throw new Error(
                '[ImageKit] Missing configuration. Set IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, and IMAGEKIT_URL_ENDPOINT'
            );
        }

        imagekit = new ImageKit({
            publicKey: IMAGEKIT_PUBLIC_KEY,
            privateKey: IMAGEKIT_PRIVATE_KEY,
            urlEndpoint: IMAGEKIT_URL_ENDPOINT,
        });

        console.log('[ImageKit] ✅ Client initialized');
    }

    return imagekit;
}

export interface UploadResult {
    url: string;
    fileId: string;
    thumbnailUrl: string;
    name: string;
    size: number;
    width?: number;
    height?: number;
}

/**
 * Upload an image to ImageKit
 */
export async function uploadImage(
    file: Buffer | string,
    fileName: string,
    folder: string = 'products'
): Promise<UploadResult> {
    const ik = getImageKit();

    console.log('[ImageKit] 📤 Uploading image:', { fileName, folder });

    try {
        const result = await ik.upload({
            file,
            fileName,
            folder: `/${folder}`,
            useUniqueFileName: true,
            tags: ['product-image', 'clownvps'],
        });

        console.log('[ImageKit] ✅ Upload successful:', {
            url: result.url,
            fileId: result.fileId,
            size: `${(result.size / 1024).toFixed(2)} KB`,
        });

        return {
            url: result.url,
            fileId: result.fileId,
            thumbnailUrl: result.thumbnailUrl,
            name: result.name,
            size: result.size,
            width: result.width,
            height: result.height,
        };
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error('[ImageKit] ❌ Upload failed:', message);
        throw new Error(`Failed to upload image: ${message}`);
    }
}

/**
 * Delete an image from ImageKit
 */
export async function deleteImage(fileId: string): Promise<void> {
    const ik = getImageKit();

    console.log('[ImageKit] 🗑️ Deleting image:', fileId);

    try {
        await ik.deleteFile(fileId);
        console.log('[ImageKit] ✅ Image deleted:', fileId);
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error('[ImageKit] ❌ Delete failed:', message);
        throw new Error(`Failed to delete image: ${message}`);
    }
}

/**
 * Get optimized URL with transformations
 */
export function getOptimizedUrl(
    url: string,
    options?: {
        width?: number;
        height?: number;
        quality?: number;
        format?: 'webp' | 'jpg' | 'png' | 'auto';
    }
): string {
    const ik = getImageKit();
    const { width, height, quality = 80, format = 'webp' } = options || {};

    const transformation: Array<Record<string, string | number>> = [];

    const tr: Record<string, string | number> = {
        quality,
        format,
    };

    if (width) tr.width = width;
    if (height) tr.height = height;

    transformation.push(tr);

    return ik.url({
        src: url,
        transformation,
    });
}

/**
 * Get thumbnail URL (150x150)
 */
export function getThumbnailUrl(url: string): string {
    return getOptimizedUrl(url, { width: 150, height: 150, quality: 75 });
}

/**
 * Get medium URL (400x400)
 */
export function getMediumUrl(url: string): string {
    return getOptimizedUrl(url, { width: 400, height: 400, quality: 80 });
}

/**
 * Get large URL (800x800)
 */
export function getLargeUrl(url: string): string {
    return getOptimizedUrl(url, { width: 800, height: 800, quality: 85 });
}

/**
 * Check if ImageKit is configured
 */
export function isImageKitConfigured(): boolean {
    return !!(IMAGEKIT_PUBLIC_KEY && IMAGEKIT_PRIVATE_KEY && IMAGEKIT_URL_ENDPOINT);
}

export const imagekitService = {
    uploadImage,
    deleteImage,
    getOptimizedUrl,
    getThumbnailUrl,
    getMediumUrl,
    getLargeUrl,
    isImageKitConfigured,
};

export default imagekitService;
