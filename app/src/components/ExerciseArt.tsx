import { useState } from 'react';
import type { Session, SessionItem } from '../engine/types';

/**
 * Image key for an item: strength/plyometric keys are used as-is; basketball keys are "section/drill".
 * Returns null where no matching picture exists.
 */
export function artKey(session: Session, item: SessionItem): string | null {
  // Warm-up / cool-down steps have a picture only when given an art key (e.g. warmup-run).
  // Calisthenics keys: `<drill>:<art>` or `<art>~recovery`.
  if (session.type === 'calisthenics') return item.key.includes('~') ? item.key.split('~')[0] : item.key.split(':').pop()!;
  if (item.tracking === 'check' && session.type !== 'hoops') return /^(warmup|cooldown)-\d+$/.test(item.key) ? null : item.key;
  // The calf-raises pair shows the machine version; the plyometric one is done on a step.
  if (item.key.includes('~')) return item.key.split('~')[0]; // cool-down copies of warm-up stretches
  return item.key.includes('/') ? item.key.split('/').pop()! : item.key;
}

/** Keys that have one picture (`<key>.png`) instead of a start/end pair. */
export const SINGLE_ART = new Set(['warmup-run', 'open-play']);
/** One centered picture on the same light card, with no Start/End captions. */
export function SingleArt({ artKey: key, name, className = '' }: { artKey: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className={`art single ${className}`.trim()} role="img" aria-label={name}>
      <figure>
        <img src={`/exercises/${key}.png`} alt="" onError={() => setFailed(true)} />
      </figure>
    </div>
  );
}
/** Start → end pictures for an exercise, on a light card (the art has light floor shadows). */
export function ExerciseArt({ artKey: key, name }: { artKey: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <div className="art art-missing" role="img" aria-label={`${name}: picture not available`}>
        Picture not available
      </div>
    );
  if (SINGLE_ART.has(key)) return <SingleArt artKey={key} name={name} />;
  return (
    <div className="art" role="img" aria-label={`${name}: start and end position`}>
      <figure>
        <img src={`/exercises/${key}-start.png`} alt="" onError={() => setFailed(true)} />
        <figcaption>Start</figcaption>
      </figure>
      <span className="art-arrow" aria-hidden="true">
        →
      </span>
      <figure>
        <img src={`/exercises/${key}-end.png`} alt="" onError={() => setFailed(true)} />
        <figcaption>End</figcaption>
      </figure>
    </div>
  );
}
