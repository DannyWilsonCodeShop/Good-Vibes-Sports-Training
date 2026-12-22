import { distanceIn, fmtPace, paceSec } from '../engine/run';
import type { Session } from '../engine/types';
import { fmtClock } from '../format';
import { RunRoute } from './RunRoute';

export function RunSummary({ session }: { session: Session }) {
  const r = session.runData;
  if (!r) return null;
  const sec = session.durationSec ?? 0;
  const u = r.unit;
  return (
    <>
      <RunRoute points={r.points} height={150} />
      <div className="run-stats" style={{ margin: '12px 0' }}>
        <div>
          <div className="v">{distanceIn(r).toFixed(2)}</div>
          <div className="caps">{u === 'mi' ? 'Miles' : 'Km'}</div>
        </div>
        <div>
          <div className="v">{fmtClock(sec)}</div>
          <div className="caps">Time</div>
        </div>
        <div>
          <div className="v">{fmtPace(paceSec(r.distanceM, sec, u))}</div>
          <div className="caps">Avg /{u}</div>
        </div>
      </div>
      {r.splits.length > 0 && (
        <>
          <div className="caps section-title">Splits</div>
          {r.splits.map((s, i) => (
            <div key={i} className="plan-row">
              <span>
                {u === 'mi' ? 'Mile' : 'Km'} {i + 1}
              </span>
              <strong>{fmtClock(s)}</strong>
            </div>
          ))}
        </>
      )}
    </>
  );
}
