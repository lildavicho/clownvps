/**
 * Cloudinary thumbnail helper (legacy compatibility).
 *
 * The desktop app currently uploads images via ImageKit, but some UI parts still
 * import a Cloudinary helper. This keeps the app working while supporting:
 * - ImageKit URLs (delegates to `getOptimizedImageUrl`)
 * - Cloudinary URLs (basic `/upload/` transformation injection)
 * - Other URLs (returned as-is)
 */

import { getOptimizedImageUrl } from '@/lib/imagekit';

function isCloudinaryUrl(url: string): boolean {
  return url.includes('res.cloudinary.com') && url.includes('/upload/');
}

function buildCloudinaryThumb(url: string, size: number): string {
  const marker = '/upload/';
  const index = url.indexOf(marker);
  if (index === -1) return url;

  const prefix = url.slice(0, index + marker.length);
  const rest = url.slice(index + marker.length);
  const transformation = `c_fill,g_auto,w_${size},h_${size},q_auto,f_auto`;
  return `${prefix}${transformation}/${rest}`;
}

export function getCloudinaryThumbnail(url: string, size = 150): string {
  if (!url) return url;

  // ImageKit (preferred)
  try {
    const optimized = getOptimizedImageUrl(url, { width: size, height: size, quality: 80 });
    if (optimized && optimized !== url) return optimized;
  } catch {
    // ignore
  }

  // Cloudinary (best-effort)
  if (isCloudinaryUrl(url)) {
    return buildCloudinaryThumb(url, size);
  }

  return url;
}

export default {
  getCloudinaryThumbnail,
};
