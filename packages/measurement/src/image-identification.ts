/** Local-only device photo validation and privacy-safe browser preprocessing. */
export const DEVICE_IMAGE_LIMITS = Object.freeze({
  maxInputBytes: 10_000_000,
  maxCompressedBytes: 1_000_000,
  maxAttempts: 2,
  maxWidth: 1600,
  maxHeight: 1600,
});

export type DeviceImageResult =
  | { ok: true; blob: Blob; width: number; height: number; strippedExif: true }
  | { ok: false; code: 'unsupported_type' | 'too_large' | 'decoded_too_large' | 'decode_failed' | 'compression_failed' };

const MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function detectSupportedImageSignature(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

/** Redraw through canvas to discard EXIF, GPS and other embedded metadata. */
export async function preprocessDeviceImage(file: Blob): Promise<DeviceImageResult> {
  if (!MIME_TYPES.has(file.type)) return { ok: false, code: 'unsupported_type' };
  if (file.size > DEVICE_IMAGE_LIMITS.maxInputBytes) return { ok: false, code: 'too_large' };

  let bitmap: { width: number; height: number; close: () => void };
  const browserWindow = globalThis as typeof globalThis & {
    createImageBitmap?: (blob: Blob) => Promise<{ width: number; height: number; close: () => void }>;
  };
  if (!browserWindow.createImageBitmap) return { ok: false, code: 'decode_failed' };
  try {
    bitmap = await browserWindow.createImageBitmap(file);
  } catch {
    return { ok: false, code: 'decode_failed' };
  }
  if (bitmap.width * bitmap.height > 40_000_000) {
    bitmap.close();
    return { ok: false, code: 'decoded_too_large' };
  }

  const scale = Math.min(1, DEVICE_IMAGE_LIMITS.maxWidth / bitmap.width, DEVICE_IMAGE_LIMITS.maxHeight / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const browserDocument = (globalThis as typeof globalThis & {
    document?: {
      createElement: (tag: 'canvas') => {
        width: number;
        height: number;
        getContext: (kind: '2d', options?: { alpha?: boolean }) => {
          drawImage: (source: unknown, dx: number, dy: number, dw: number, dh: number) => void;
        } | null;
        toBlob: (callback: (blob: Blob | null) => void, type?: string, quality?: number) => void;
      };
    };
  }).document;
  if (!browserDocument) return { ok: false, code: 'compression_failed' };
  const canvas = browserDocument.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) {
    bitmap.close();
    return { ok: false, code: 'compression_failed' };
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  try {
    let quality = 0.82;
    let blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    while (blob && blob.size > DEVICE_IMAGE_LIMITS.maxCompressedBytes && quality > 0.55) {
      quality -= 0.09;
      blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    }
    if (!blob || blob.size > DEVICE_IMAGE_LIMITS.maxCompressedBytes) return { ok: false, code: 'compression_failed' };
    return { ok: true, blob, width, height, strippedExif: true };
  } catch {
    return { ok: false, code: 'compression_failed' };
  }
}
