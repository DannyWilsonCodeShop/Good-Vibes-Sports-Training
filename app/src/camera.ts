/**
 * Progress-photo picker. Native: @capacitor/camera. Web: hidden file input.
 * Returns null when the user cancels; throws PermissionDeniedError when access is denied.
 */
import { BRAND_NAME } from './brand';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { isNative } from './native';

export type PhotoSource = 'camera' | 'library';

export class PermissionDeniedError extends Error {
  readonly source: PhotoSource;
  constructor(source: PhotoSource) {
    super(
      source === 'camera'
        ? `Camera access is off. Enable it in Settings > ${BRAND_NAME} > Camera.`
        : `Photo access is off. Enable it in Settings > ${BRAND_NAME} > Photos.`,
    );
    this.name = 'PermissionDeniedError';
    this.source = source;
  }
}

/** True when a photo can be picked: native plugin, or a browser with a DOM. */
export function canUseCamera(): boolean {
  return isNative() || (typeof document !== 'undefined' && typeof document.createElement === 'function');
}

/** True for the plugin's "user cancelled" rejection. */
export function isCancelError(e: unknown): boolean {
  const msg = String((e as { message?: unknown })?.message ?? e).toLowerCase();
  return msg.includes('cancel');
}

/** True for a permission-denied rejection from the plugin. */
export function isDeniedError(e: unknown): boolean {
  const msg = String((e as { message?: unknown })?.message ?? e).toLowerCase();
  return msg.includes('denied') || msg.includes('permission');
}

export function pickFromFileInput(source: PhotoSource): Promise<Blob | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (source === 'camera') input.setAttribute('capture', 'user');
    input.style.display = 'none';
    let done = false;
    const finish = (b: Blob | null) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(b);
    };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

async function pickNative(source: PhotoSource): Promise<Blob | null> {
  const key = source === 'camera' ? 'camera' : 'photos';
  let perm = (await Camera.checkPermissions())[key];
  if (perm === 'prompt' || perm === 'prompt-with-rationale') {
    perm = (await Camera.requestPermissions({ permissions: [key] }))[key];
  }
  if (perm === 'denied') throw new PermissionDeniedError(source);
  try {
    const photo = await Camera.getPhoto({
      source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      resultType: CameraResultType.Uri,
      quality: 90,
      correctOrientation: true,
      allowEditing: false,
      saveToGallery: false,
    });
    if (!photo.webPath) return null;
    return await (await fetch(photo.webPath)).blob();
  } catch (e) {
    if (isCancelError(e)) return null;
    if (isDeniedError(e)) throw new PermissionDeniedError(source);
    throw e;
  }
}

export async function pickPhoto(source: PhotoSource): Promise<Blob | null> {
  return isNative() ? pickNative(source) : pickFromFileInput(source);
}
