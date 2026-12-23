import { breakMs, playMs } from '../engine/openplay';
import type { Session } from '../engine/types';
import { fmtClock } from '../format';

/** Play time, break time, focus and notes of a finished Open play session. */
export function OpenPlayDetails({ session }: { session: Session }) {
  const op = session.openPlay;
  if (!op) return null;
  const stop = op.endedAt ?? (session.finishedAt ? Date.parse(session.finishedAt) : op.startedAt);
  return (
    <div className="entry" aria-label="Open play details">
      <div className="row">
        <strong>Play time</strong>
        <span>{fmtClock(Math.round(playMs(op, stop) / 1000))}</span>
      </div>
      <div className="row">
        <strong>Break time</strong>
        <span>{fmtClock(Math.round(breakMs(op, stop) / 1000))}</span>
      </div>
      {op.focus && (
        <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>
          <span className="muted">Focus: </span>
          {op.focus}
        </div>
      )}
      {op.notes && (
        <div className="small" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>
          <span className="muted">Notes: </span>
          {op.notes}
        </div>
      )}
    </div>
  );
}
