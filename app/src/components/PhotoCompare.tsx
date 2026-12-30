import { useEffect, useMemo, useState } from 'react';
import { photoUrl } from '../aws/photos';
import { ANGLES, ANGLE_LABEL, KIND_LABEL, defaultComparePair, photoFor, weeksWithAngle, type Angle } from '../engine/photoTimeline';
import type { PhotoRecord } from '../engine/coach/types';
import { fmtShort } from '../format';

/** A viewable address for a stored photo (local copy while it waits to upload, else a short-lived link). */
export function usePhotoUrl(key: string): { url: string | null; failed: boolean } {
  const [state, setState] = useState<{ key: string; url: string | null; failed: boolean }>({ key, url: null, failed: false });
  useEffect(() => {
    let live = true;
    photoUrl(key)
      .then((url) => live && setState({ key, url, failed: false }))
      .catch(() => live && setState({ key, url: null, failed: true }));
    return () => {
      live = false;
    };
  }, [key]);
  return state.key === key ? { url: state.url, failed: state.failed } : { url: null, failed: false };
}

/** A square or tall tile showing one photo; tapping opens it full screen. */
export function PhotoTile({ photo, className, onOpen, showLabel = false }: { photo: PhotoRecord; className: string; onOpen: (p: PhotoRecord) => void; showLabel?: boolean }) {
  const { url, failed } = usePhotoUrl(photo.key);
  return (
    <button
      type="button"
      className={className}
      style={url ? { backgroundImage: `url("${url}")` } : undefined}
      aria-label={`${ANGLE_LABEL[photo.angle]} photo, ${fmtShort(photo.date)}. Open full screen`}
      onClick={() => onOpen(photo)}
    >
      {showLabel && <span className="ps-label">{ANGLE_LABEL[photo.angle]}</span>}
      {failed && <span className="muted tiny">Could not load</span>}
    </button>
  );
}

/** Two weeks side by side for one angle. Default: Start and End, or Start and the latest week. */
export function PhotoCompare({ photos, onOpen }: { photos: PhotoRecord[]; onOpen: (p: PhotoRecord) => void }) {
  const firstAngle = ANGLES.find((a) => photos.some((p) => p.angle === a)) ?? 'front';
  const [angle, setAngle] = useState<Angle>(firstAngle);
  const weeks = useMemo(() => weeksWithAngle(photos, angle), [photos, angle]);
  const [picks, setPicks] = useState<{ a?: string; b?: string }>({});
  const def = useMemo(() => defaultComparePair(photos, angle), [photos, angle]);
  const valid = (w?: string) => (w && weeks.some((x) => x.weekStart === w) ? w : undefined);
  const a = valid(picks.a) ?? def?.a;
  const b = valid(picks.b) ?? def?.b ?? undefined;

  const label = (w: (typeof weeks)[number]) => `${KIND_LABEL[w.kind]} · ${fmtShort(w.weekStart)}`;
  const column = (which: 'a' | 'b', week: string | undefined) => {
    const p = week ? photoFor(photos, week, angle) : null;
    return (
      <div className="pp-cmp-pick">
        <select aria-label={which === 'a' ? 'First week' : 'Second week'} value={week ?? ''} onChange={(e) => setPicks((s) => ({ ...s, [which]: e.target.value }))}>
          {!week && <option value="">No photo</option>}
          {weeks.map((w) => (
            <option key={w.weekStart} value={w.weekStart}>
              {label(w)}
            </option>
          ))}
        </select>
        {p ? <PhotoTile photo={p} className="pp-cmp-img" onOpen={onOpen} /> : <div className="pp-cmp-img" />}
        <div className="muted tiny" style={{ textAlign: 'center' }}>{p ? fmtShort(p.date) : ''}</div>
      </div>
    );
  };

  return (
    <div>
      <div className="segmented" role="group" aria-label="Angle">
        {ANGLES.map((x) => (
          <button key={x} className={x === angle ? 'active' : ''} onClick={() => { setAngle(x); setPicks({}); }}>
            {ANGLE_LABEL[x]}
          </button>
        ))}
      </div>
      {weeks.length === 0 ? (
        <p className="muted small">No {ANGLE_LABEL[angle].toLowerCase()} photos yet.</p>
      ) : (
        <>
          <div className="pp-cmp">
            {column('a', a)}
            {column('b', b)}
          </div>
          {weeks.length < 2 && <p className="muted small">Add a {ANGLE_LABEL[angle].toLowerCase()} photo in another week to compare.</p>}
        </>
      )}
    </div>
  );
}
