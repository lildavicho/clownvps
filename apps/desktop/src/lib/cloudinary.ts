/**
 * Cloudinary Image Upload Helper
 * Uploads images to Cloudinary using unsigned upload preset.
 */

const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

type CloudinaryUploadResponse = {
  secure_url: string;
  public_id: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
};

export async function uploadToCloudinary(
  file: File,
  options?: { onProgress?: (percent: number) => void }
): Promise<string> {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
    throw new Error('Cloudinary no está configurado. Revisa VITE_CLOUDINARY_CLOUD_NAME y VITE_CLOUDINARY_UPLOAD_PRESET.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('folder', 'products');

  const url = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

  return await new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);

    xhr.upload.onprogress = (event: ProgressEvent<EventTarget>) => {
      if (!event.lengthComputable) return;
      const percent = Math.round((event.loaded / event.total) * 100);
      options?.onProgress?.(percent);
    };

    xhr.onload = () => {
      try {
        if (xhr.status < 200 || xhr.status >= 300) {
          const errorBody = xhr.responseText ? (JSON.parse(xhr.responseText) as { error?: { message?: string } }) : null;
          reject(new Error(errorBody?.error?.message || `Cloudinary upload failed (HTTP ${xhr.status})`));
          return;
        }

        const data = JSON.parse(xhr.responseText) as CloudinaryUploadResponse;
        resolve(data.secure_url);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        reject(new Error(`Cloudinary upload parsing failed: ${message}`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('No se pudo subir la imagen. Verifica la conexión a internet.'));
    };

    xhr.send(formData);
  });
}

export function getCloudinaryThumbnail(url: string, width = 100): string {
  if (!url || !url.includes('cloudinary')) {
    return url;
  }

  return url.replace('/upload/', `/upload/w_${width},h_${width},c_fill,q_auto,f_auto/`);
}

export default { uploadToCloudinary, getCloudinaryThumbnail };

