import { BRAND_NAME } from '../brand';
import { useEffect, useState } from 'react';
import { canUseCamera, isCancelError, PermissionDeniedError, pickPhoto, type PhotoSource } from '../camera';
import { pendingPhotos } from '../aws/photos';
import { ANGLE_LABEL, type Angle } from '../engine/photoTimeline';

export const PHOTO_GUIDANCE = 'Stand tall, arms relaxed, whole body in frame.';

/** Short how-to shown when the camera or photo library permission is off. */
export function permissionHelp(source: PhotoSource): string {
  return source === 'camera'
    ? `Allow camera access in Settings > ${BRAND_NAME}, or choose a photo from your library. You can also skip photos.`
    : `Allow photo access in Settings > ${BRAND_NAME}, or use the camera. You can also skip photos.`;
}

/** Ids of photos still waiting in the upload outbox. Re-checked every few seconds while mounted. */
export function usePendingIds(): Set<string> {
  const [ids, setIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    let live = true;
    const check = () =>
      pendingPhotos()
        .then((p) => live && setIds(new Set(p.map((x) => x.id))))
        .catch(() => {});
    check();
    const t = setInterval(check, 3000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  return ids;
}

/**
 * One photo tile (front, side or back): Camera and Library buttons, a thumbnail once a photo is chosen,
 * Retake and Remove, and a note while the photo waits to upload. The parent receives the picked file.
 */
export function PhotoSlot({
  angle,
  url,
  queued = false,
  onPicked,
  onRemove,
  onMessage,
}: {
  angle: Angle;
  /** Thumbnail address (local blob or presigned link); null when there is no photo yet. */
  url: string | null;
  queued?: boolean;
  onPicked: (file: Blob) => void | Promise<void>;
  onRemove?: () => void;
  /** When given, problems (like a denied permission) go to the parent to show in a wider space. */
  onMessage?: (message: string | null) => void;
}) {
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const msg = onMessage ? null : localMsg;
  const setMsg = onMessage ?? setLocalMsg;
  const has = !!url;
  const label = ANGLE_LABEL[angle];

  async function pick(source: PhotoSource) {
    setMsg(null);
    try {
      const file = await pickPhoto(source);
      if (file) await onPicked(file);
    } catch (e) {
      if (isCancelError(e)) return;
      setMsg(e instanceof PermissionDeniedError ? permissionHelp(e.source) : (e as Error)?.message || 'Could not add that photo.');
    }
  }

  return (
    <div className="ps" data-angle={angle}>
      <div className={`ps-tile ${has ? 'has' : ''}`} style={url ? { backgroundImage: `url("${url}")` } : undefined} role="img" aria-label={`${label} photo${has ? '' : ', empty'}`}>
        <span className="ps-label">{label}</span>
        {!has && <span className="ps-plus" aria-hidden="true">+</span>}
      </div>
      <div className="ps-actions">
        {has ? (
          <>
            <button type="button" className="link" onClick={() => pick(canUseCamera() ? 'camera' : 'library')}>
              Retake
            </button>
            {onRemove && (
              <button type="button" className="link danger" onClick={onRemove}>
                Remove
              </button>
            )}
          </>
        ) : (
          <>
            {canUseCamera() && (
              <button type="button" className="link" onClick={() => pick('camera')}>
                Camera
              </button>
            )}
            <button type="button" className="link" onClick={() => pick('library')}>
              Library
            </button>
          </>
        )}
      </div>
      {queued && <div className="ps-note">Will upload when online</div>}
      {msg && <div className="ps-note danger" role="alert">{msg}</div>}
    </div>
  );
}
