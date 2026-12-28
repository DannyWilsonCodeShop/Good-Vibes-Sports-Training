import type { Session } from '../engine/types';
import { yogaFlowName, yogaPosesDone, yogaPosesSkipped } from '../engine/yoga';
import { fmtClock } from '../format';

/** Flow, time spent and poses completed for a finished yoga session. */
export function YogaDetails({ session }: { session: Session }) {
  const y = session.yoga;
  if (session.type !== 'yoga' || !y) return null;
  return (
    <div className="entry" aria-label="Yoga details">
      <div className="row">
        <strong>Flow</strong>
        <span>{yogaFlowName(y.kind)}</span>
      </div>
      <div className="row">
        <strong>Time spent</strong>
        <span>{fmtClock(session.durationSec ?? 0)}</span>
      </div>
      <div className="row">
        <strong>Poses completed</strong>
        <span>
          {yogaPosesDone(session)} of {session.items.length}
        </span>
      </div>
      {yogaPosesSkipped(session) > 0 && (
        <div className="row">
          <strong>Skipped</strong>
          <span>{yogaPosesSkipped(session)}</span>
        </div>
      )}
    </div>
  );
}
