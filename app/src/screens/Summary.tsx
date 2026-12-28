import { BADGES } from '../engine/awards';
import { EXERCISE_BY_ID } from '../data/exercises';
import { bestSet, startFor } from '../engine/session';
import type { Session, SessionItem } from '../engine/types';
import { weeklyStats } from '../engine/weekly';
import { isPersonalRecord } from '../engine/weightEngine';
import { caliDrillTotals, caliTotalReps } from '../engine/calisthenics';
import { fmtClock, fmtDate, fmtMinutes } from '../format';
import { RunSummary } from '../run/RunSummary';
import { OpenPlayDetails } from '../components/OpenPlayDetails';
import { YogaDetails } from '../components/YogaDetails';

export function setText(s: Session, it: SessionItem): string {
  if (it.tracking === 'check') return it.sets.length ? 'Done' : '';
  const timed = it.tracking === 'timed' || it.tracking === 'seconds';
  const list = it.sets.map((x) => (it.tracking === 'weighted' ? `${x.weight}×${x.reps}` : timed ? fmtClock(x.reps) : `${x.reps}`)).join(', ');
  if (it.tracking === 'weighted') return `${list} ${s.unit ?? ''}`.trim();
  if (it.tracking === 'count') return `${list} makes`;
  return timed ? list : `${list} reps`;
}

export function Summary({ session, before, weeklyGoal, newBadgeIds = [], onDone }: { session: Session; before: Session[]; newBadgeIds?: string[]; weeklyGoal: number; onDone: () => void }) {
  const after = [...before, session];
  const logged = session.items.filter((i) => i.sets.length > 0 && i.tracking !== 'check');
  const levelUps = session.items.filter((i) => i.levelUp);
  const week = weeklyStats(after, weeklyGoal, new Date(), 1)[0];
  const badges = newBadgeIds.map((id) => BADGES.find((b) => b.id === id)).filter((b) => !!b);
  return (
    <>
      <div className="center" style={{ paddingTop: 10 }}>
        <div style={{ fontSize: '2.6rem' }}>💪</div>
        <h1>Workout saved</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {session.title} · {fmtDate(session.startedAt)} · {fmtMinutes(session.durationSec ?? 0)}
        </p>
        <p className="done-text" style={{ fontWeight: 800 }}>
          {week.count} of {week.goal} workouts this week{week.met ? ' · goal met!' : ''}
        </p>
      </div>
      {badges.length > 0 && (
        <div className="new-badges">
          <div className="caps">New badge</div>
          {badges.map((b) => (
            <strong key={b!.id}>★ {b!.title}</strong>
          ))}
        </div>
      )}
      {levelUps.length > 0 && (
        <div className="levelups">
          <div className="caps">Level ups</div>
          {levelUps.map((it) => (
            <div key={it.key} className="levelups-row">
              <strong>{it.name}</strong>
              <span>
                {it.levelUp!.from} → {it.levelUp!.to} {session.unit}
              </span>
            </div>
          ))}
        </div>
      )}
      {session.type === 'run' && <RunSummary session={session} />}
      <OpenPlayDetails session={session} />
      <YogaDetails session={session} />
      {session.type === 'calisthenics' && (
        <>
          <div className="entry">
            <div className="row">
              <strong>Total reps</strong>
              <strong className="accent-text">{caliTotalReps(session)}</strong>
            </div>
          </div>
          {caliDrillTotals(session).map((r) => (
            <div key={r.group} className="entry">
              <div className="row">
                <strong>{r.group}</strong>
                <span className="muted small">
                  {r.done} {r.done === 1 ? 'exercise' : 'exercises'}
                  {r.reps > 0 ? ` · ${r.reps} reps` : ''}
                </span>
              </div>
            </div>
          ))}
        </>
      )}
      {(session.type === 'calisthenics' || session.type === 'yoga' ? [] : logged).map((it) => {
        const weighted = session.type === 'strength' && it.tracking === 'weighted';
        const prev = weighted ? bestSet(before, it.key, session.unit ?? 'lb') : null;
        const pr = weighted && prev && it.sets.some((s) => isPersonalRecord(prev, s));
        const next = weighted && EXERCISE_BY_ID[it.key] ? startFor(after, it.key, session.goal ?? 'strength', session.unit ?? 'lb') : null;
        return (
          <div key={it.key} className="entry">
            <div className="row">
              <strong>
                {it.name}
                {pr && <span className="badge done">PR</span>}
              </strong>
              <span className="muted tiny">⏱ {fmtClock(it.activeSec)}</span>
            </div>
            <div className="muted small">{setText(session, it)}</div>
            {next?.weight && (
              <div className="small">
                Next time: <strong className="accent-text">{next.weight} {session.unit}</strong>
                {next.baseline && <span className="muted"> (still finding your baseline)</span>}
              </div>
            )}
          </div>
        );
      })}
      <button className="primary big" style={{ marginTop: 20 }} onClick={onDone}>
        Done
      </button>
    </>
  );
}
