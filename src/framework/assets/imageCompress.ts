export interface ImageCompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  mimeType?: 'image/webp' | 'image/jpeg' | 'image/png';
  maxBytes?: number;
}

const MIN_QUALITY = 0.3;
const MAX_ENCODE_ATTEMPTS = 5;
const MAX_DIMENSION = 16384;
const MAX_PIXELS = 16 * 1024 * 1024;

function dimension(value: number | undefined, fallback: number): number {
  return value && Number.isFinite(value) && value > 0
    ? Math.max(1, Math.min(MAX_DIMENSION, Math.floor(value))) : fallback;
}

/** Best-effort byte budget. Returns the input on unsupported platforms or decode failure. */
export async function compressImageBlob(file: Blob, options: ImageCompressOptions = {}): Promise<Blob> {
  if (!(file instanceof Blob) || !file.size || typeof document === 'undefined' ||
      typeof Image === 'undefined' || typeof URL === 'undefined' ||
      !URL.createObjectURL || !URL.revokeObjectURL) return file;

  let canvas: HTMLCanvasElement | undefined;
  let image: HTMLImageElement | undefined;
  let url: string | undefined;
  let best: Blob | undefined;
  try {
    const surface = canvas = document.createElement('canvas');
    if (typeof surface.toBlob !== 'function') return file;
    const context = surface.getContext('2d');
    if (!context) return file;
    const img = image = new Image();
    const src = url = URL.createObjectURL(file);
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.src = src;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!(width > 0 && height > 0 && Number.isFinite(width * height))) return file;
    let scale = Math.min(1, dimension(options.maxWidth, 1920) / width,
      dimension(options.maxHeight, MAX_DIMENSION) / height, Math.sqrt(MAX_PIXELS / (width * height)));
    const type = options.mimeType ?? 'image/webp';
    const budget = options.maxBytes ?? 0;
    let quality = Math.max(MIN_QUALITY, Math.min(1, options.quality ?? 0.82));
    if (!Number.isFinite(quality)) quality = 0.82;
    let redraw = true;
    for (let attempt = 0; attempt < MAX_ENCODE_ATTEMPTS; attempt++) {
      if (redraw) {
        surface.width = Math.max(1, Math.round(width * scale));
        surface.height = Math.max(1, Math.round(height * scale));
        context.drawImage(img, 0, 0, surface.width, surface.height);
        redraw = false;
      }
      const blob = await new Promise<Blob | null>(resolve => surface.toBlob(resolve, type, quality));
      if (!blob?.size) break;
      if (!best || blob.size < best.size) best = blob;
      if (!Number.isFinite(budget) || budget <= 0 || blob.size <= budget) break;
      if (type !== 'image/png' && blob.type !== 'image/png' && quality > MIN_QUALITY && attempt < 2) {
        quality = Math.max(MIN_QUALITY, quality - 0.1);
      } else {
        if (surface.width === 1 && surface.height === 1) break;
        scale *= Math.min(0.7, Math.sqrt(budget / blob.size));
        redraw = true;
      }
    }
  } catch {
    // A later retry may fail even after a successful encode.
  } finally {
    if (url !== undefined) URL.revokeObjectURL(url);
    if (image) {
      image.onload = image.onerror = null;
      image.removeAttribute?.('src');
    }
    if (canvas) canvas.width = canvas.height = 0;
  }
  return best ?? file;
}

/** Formats a byte count as `B`, `KB` or `MB` with at most one decimal. */
export function formatBytes(bytes: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const mb = bytes >= 1024 * 1024;
  const value = bytes / (mb ? 1024 * 1024 : 1024);
  return `${value.toFixed(1).replace(/\.0$/, '')} ${mb ? 'MB' : 'KB'}`;
}
