/**
 * ImageKit Helper for Frontend
 * Handles image uploads and URL transformations
 */

import ImageKit from 'imagekit-javascript';

const IMAGEKIT_PUBLIC_KEY = import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY as string | undefined;
const IMAGEKIT_URL_ENDPOINT = import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT as string | undefined;

// Initialize ImageKit client (only if configured)
const imagekit = IMAGEKIT_PUBLIC_KEY && IMAGEKIT_URL_ENDPOINT
    ? new ImageKit({
        publicKey: IMAGEKIT_PUBLIC_KEY,
        urlEndpoint: IMAGEKIT_URL_ENDPOINT,
    })
    : null;

/**
 * Upload product image via backend API
 */
export async function uploadProductImage(
    file: File,
    options?: { onProgress?: (percent: number) => void }
): Promise<string> {
    const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
    const token = localStorage.getItem('auth_token');

    const formData = new FormData();
    formData.append('image', file);

    return new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_URL}/api/upload/product-image`);

        // Add auth header if token exists
        if (token) {
            xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }

        // Track upload progress
        xhr.upload.onprogress = (event: ProgressEvent<EventTarget>) => {
            if (!event.lengthComputable) return;
            const percent = Math.round((event.loaded / event.total) * 100);
            options?.onProgress?.(percent);
        };

        xhr.onload = () => {
            try {
                if (xhr.status < 200 || xhr.status >= 300) {
                    const errorBody = xhr.responseText
                        ? (JSON.parse(xhr.responseText) as { error?: string; message?: string })
                        : null;
                    reject(new Error(errorBody?.message || errorBody?.error || `Upload failed (HTTP ${xhr.status})`));
                    return;
                }

                const data = JSON.parse(xhr.responseText) as { success: boolean; url: string; fileId: string };

                if (!data.success || !data.url) {
                    reject(new Error('Upload response missing URL'));
                    return;
                }

                resolve(data.url);
            } catch (error: unknown) {
                const message = error instanceof Error ? error.message : 'Unknown error';
                reject(new Error(`Failed to parse upload response: ${message}`));
            }
        };

        xhr.onerror = () => {
            reject(new Error('No se pudo subir la imagen. Verifica la conexión a internet.'));
        };

        xhr.send(formData);
    });
}

/**
 * Get optimized image URL with transformations
 */
export function getOptimizedImageUrl(
    url: string,
    options?: {
        width?: number;
        height?: number;
        quality?: number;
    }
): string {
    // If ImageKit is not configured or URL is not from ImageKit, return original
    if (!imagekit || !url || !url.includes('imagekit.io')) {
        return url;
    }

    const { width, height, quality = 80 } = options || {};

    const transformation: Record<string, string | number>[] = [{
        quality,
        format: 'webp',
        ...(width && { width }),
        ...(height && { height }),
    }];

    return imagekit.url({
        src: url,
        transformation,
    });
}

/**
 * Get thumbnail URL (150x150)
 */
export function getThumbnailUrl(url: string): string {
    return getOptimizedImageUrl(url, { width: 150, height: 150 });
}

/**
 * Get medium URL (400x400)
 */
export function getMediumUrl(url: string): string {
    return getOptimizedImageUrl(url, { width: 400, height: 400 });
}

/**
 * Get large URL (800x800)
 */
export function getLargeUrl(url: string): string {
    return getOptimizedImageUrl(url, { width: 800, height: 800 });
}

/**
 * Check if ImageKit is configured
 */
export function isImageKitConfigured(): boolean {
    return !!(IMAGEKIT_PUBLIC_KEY && IMAGEKIT_URL_ENDPOINT);
}

export default {
    uploadProductImage,
    getOptimizedImageUrl,
    getThumbnailUrl,
    getMediumUrl,
    getLargeUrl,
    isImageKitConfigured,
};
