/** Photo resizing for progress photos (Requirement 10.2). Output is a JPEG no larger than maxSide on its long edge. */

/** Size that fits inside maxSide x maxSide, keeping the aspect ratio. Never upscales. */
export function fitWithin(w: number, h: number, maxSide: number): { w: number; h: number } {
  if (!(w > 0) || !(h > 0)) return { w: 1, h: 1 };
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

export async function resizeToJpeg(
  file: Blob,
  maxSide = 1280,
  quality = 0.8,
): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { w, h } = fitWithin(bmp.width, bmp.height, maxSide);
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(bmp, 0, 0, w, h);
      return { blob: await canvas.convertToBlob({ type: 'image/jpeg', quality }), w, h };
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (!blob) throw new Error('Could not encode photo');
    return { blob, w, h };
  } finally {
    bmp.close();
  }
}

/** S3 key for a photo: photos/<sub>/<id>.jpg (the server builds the same key from the caller's sub). */
export function photoKey(sub: string, id: string): string {
  return `photos/${sub}/${id}.jpg`;
}
