import { useState } from 'react';
import type { Session, SessionItem } from '../engine/types';

/**
 * Image key for an item: strength/plyometric keys are used as-is; basketball keys are "section/drill".
 * Returns null where no matching picture exists.
 */
export function artKey(session: Session, item: SessionItem): string | null {
  // Warm-up / cool-down steps have a picture only when given an art key (e.g. warmup-run).
  if (item.tracking === 'check' && session.type !== 'hoops') return /^(warmup|cooldown)-\d+$/.test(item.key) ? null : item.key;
  // The calf-raises pair shows the machine version; the plyometric one is done on a step.
  if (item.key.includes('~')) return item.key.split('~')[0]; // cool-down copies of warm-up stretches
  return item.key.includes('/') ? item.key.split('/').pop()! : item.key;
}

/** Start → end pictures for an exercise, on a light card (the art has light floor shadows). */
export function ExerciseArt({ artKey: key, name }: { artKey: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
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
