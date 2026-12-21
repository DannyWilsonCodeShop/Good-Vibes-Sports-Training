import { useEffect, useState } from 'react';
import { JUMP_EXERCISES, JUMP_REST_LIMIT_SEC } from '../data/airAlert';
import { COACHING_KEYS, HOOPS_SECTIONS } from '../data/basketball';
import { EXERCISE_BY_ID } from '../data/exercises';
import { recommendAfter, startFor } from '../engine/session';
import type { LoggedSet, Session, SessionItem } from '../engine/types';
import {
  currentIndex,
  doNow,
  isComplete,
  lastLogged,
  liveActiveSec,
  logSet,
  setsLeft,
  skip,
  totalSets,
  undoLastSet,
  upcoming,
} from '../engine/wizard';
import { GOALS, STEP, classify, perSide, type Recommendation, type RepRange, type Unit } from '../engine/weightEngine';
import { fmtClock, fmtDayShort } from '../format';
import type { AppData } from '../store';

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

interface Props {
  data: AppData;
  session: Session;
  onFinish: () => void;
  onDiscard: () => void;
  onHide: () => void;
  onProgress: (key: string) => void;
}

export function Wizard({ data, session, onFinish, onDiscard, onHide, onProgress }: Props) {
  const now = useNow();
  const [sheet, setSheet] = useState<'list' | 'exit' | null>(null);
  const update = (s: Session) => data.setActive(s);
  const idx = currentIndex(session);
  const item = idx === -1 ? null : session.items[idx];
  const total = totalSets(session);
  const done = total - setsLeft(session);
  const clock = item ? liveActiveSec(session, idx, now) : (now - Date.parse(session.startedAt)) / 1000;

  return (
    <>
      <div className="wiz-top">
        <button className="icon-btn" aria-label="Close" onClick={() => setSheet('exit')}>
          ✕
        </button>
        <div className="title">{session.title}</div>
        <div className="timer" title="Time on this exercise">
          ⏱ {fmtClock(clock)}
        </div>
      </div>
      <div className="progress">
        <div style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>

      {item ? (
        <Step key={`${idx}-${item.sets.length}`} data={data} session={session} idx={idx} item={item} now={now} update={update} />
      ) : (
        <AllDone session={session} update={update} onFinish={onFinish} />
      )}

      {item && (
        <div className="next">
          <NextLine session={session} idx={idx} />
          <div className="next-links">
            <button className="link" onClick={() => setSheet('list')}>
              List
            </button>
            {(session.type === 'jump' || (session.type === 'strength' && EXERCISE_BY_ID[item.key])) && (
              <button className="link small" onClick={() => onProgress(session.type === 'jump' ? 'jump' : item.key)}>
                Progress
              </button>
            )}
          </div>
        </div>
      )}

      {sheet === 'list' && (
        <WhatsLeft
          session={session}
          now={now}
          onClose={() => setSheet(null)}
          onDoNow={(i) => {
            update(doNow(session, i, Date.now()));
            setSheet(null);
          }}
          onUndo={() => {
            update(undoLastSet(session, Date.now()));
            setSheet(null);
          }}
        />
      )}
      {sheet === 'exit' && (
        <div className="overlay" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Leave this workout?</h2>
            <p className="muted small">
              {done} of {total} done. Everything is saved as you go.
            </p>
            <div className="stack">
              <button className="primary" onClick={() => setSheet(null)}>
                Keep going
              </button>
              <button className="secondary" onClick={onHide}>
                Leave for now (resume from Home)
              </button>
              <button className="done-btn" onClick={onFinish}>
                Finish and save
              </button>
              <button className="text-btn danger" onClick={() => confirm('Discard this workout? Logged sets will be lost.') && onDiscard()}>
                Discard workout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function NextLine({ session, idx }: { session: Session; idx: number }) {
  const item = session.items[idx];
  const order = upcoming(session);
  const next = order.length ? session.items[order[0]] : null;
  const leftAfter = Math.max(0, setsLeft(session) - 1);
  const moreSets = item.sets.length + 1 < item.targetSets;
  return (
    <div>
      <div style={{ fontWeight: 600 }}>
        {moreSets ? `Next: ${item.name} · set ${item.sets.length + 2}` : next ? `Next: ${next.name}` : 'Last one. Then finish.'}
      </div>
      <div className="muted small">{leftAfter} left after this</div>
    </div>
  );
}

function strengthTip(rec: Recommendation | null, last: LoggedSet | undefined, unit: Unit, range: RepRange): string | null {
  if (!rec || !last) return null;
  const diff = rec.weight - last.weight;
  if (rec.action === 'increase')
    return diff > STEP[unit]
      ? `Jump to ${rec.weight} ${unit}: ${last.reps} reps is well above ${range.min}-${range.max}`
      : `Up ${diff} ${unit}: you did ${last.reps} reps last set`;
  if (rec.action === 'decrease') return `Down ${-diff} ${unit}: ${last.reps} reps was under ${range.min}`;
  return `Same weight: ${last.reps} reps is in range`;
}

// ---------------------------------------------------------------- one step

interface StepProps {
  data: AppData;
  session: Session;
  idx: number;
  item: SessionItem;
  now: number;
  update: (s: Session) => void;
}

function Step({ data, session, idx, item, now, update }: StepProps) {
  const unit = session.unit ?? data.settings.unit;
  const goal = session.goal ?? 'strength';
  const range = GOALS[goal].range;
  const lib = EXERCISE_BY_ID[item.key];
  const last = item.sets[item.sets.length - 1];
  const isStrength = session.type === 'strength';
  const weighted = item.tracking === 'weighted';
  const inBaseline = !!item.baseline && !item.sets.some((s) => classify(s.reps, range) === 'stay');
  const start = isStrength && weighted ? startFor(data.sessions, item.key, goal, unit) : null;
  const rec = isStrength && weighted && last ? recommendAfter(last, goal, unit, inBaseline) : null;

  const initialWeight = rec?.weight ?? start?.weight ?? null;
  const initialReps =
    item.tracking === 'reps' ? (item.targetReps ?? 0) : weighted || item.tracking === 'bodyweight' ? Math.round((range.min + range.max) / 2) : null;
  const [weight, setWeight] = useState<string>(initialWeight?.toString() ?? '');
  const [reps, setReps] = useState<string>(initialReps?.toString() ?? '');

  const sinceSec = Math.round((now - Date.parse(last?.at ?? item.startedAt ?? new Date(now).toISOString())) / 1000);
  const timedEntry = item.tracking === 'timed' || item.tracking === 'seconds';
  const value = timedEntry && reps === '' ? sinceSec : Number(reps);
  const w = Number(weight);
  const canLog = item.tracking === 'check' || (value > 0 && (!weighted || w > 0));

  function log() {
    if (!canLog) return;
    update(logSet(session, item.tracking === 'check' ? { weight: 0, reps: 1 } : { weight: weighted ? w : 0, reps: value }, Date.now()));
  }
  const bump = (d: number) => setReps(String(Math.max(0, (reps === '' ? value : Number(reps)) + d)));

  const jumpInfo = JUMP_EXERCISES.find((j) => j.key === item.key);
  const sectionIdx = HOOPS_SECTIONS.findIndex((s) => s.name === item.group);
  const section = HOOPS_SECTIONS[sectionIdx];
  const sectionItems = session.items.filter((it) => it.group === item.group);
  const firstInSection = sectionItems[0] === item;

  // ---- header line
  let over = '';
  if (session.type === 'hoops') over = `${item.group} · ${sectionItems.indexOf(item) + 1} of ${sectionItems.length}`;
  else if (item.tracking === 'check') over = item.group;
  else if (session.type === 'jump') over = `${fmtDayShort(session.startedAt)} · ${session.dayName ?? ''}`;
  else over = item.group;

  const showSets = item.tracking !== 'check' && item.targetSets > 1;

  return (
    <>
      <div className="caps center">{over}</div>
      <div className="wiz-name">{item.name}</div>
      {showSets && (
        <div className="wiz-sub">
          Set {item.sets.length + 1} of {item.targetSets}
          {jumpInfo?.eachLeg ? ' · each leg' : ''}
          <span className="dots">
            {Array.from({ length: item.targetSets }, (_, i) => (
              <span key={i} className={`dot ${i < item.sets.length ? 'done' : i === item.sets.length ? 'now' : ''}`}>
                {i < item.sets.length ? '✓' : ''}
              </span>
            ))}
          </span>
        </div>
      )}
      {inBaseline && weighted && (
        <div className="center" style={{ marginTop: 8 }}>
          <span className="badge accent">Baseline: finding your weight</span>
        </div>
      )}
      {item.detail && <p className="note">{item.detail}</p>}
      {session.type === 'jump' && <JumpRest session={session} idx={idx} now={now} massage={jumpInfo?.massage ?? 'legs'} />}
      {session.type === 'hoops' && firstInSection && section?.details && <p className="note accent-text">{section.details.join(' ')}</p>}
      {session.type === 'hoops' && firstInSection && <p className="note">{COACHING_KEYS[sectionIdx % COACHING_KEYS.length]}</p>}

      {/* ---------- entry ---------- */}
      {weighted && (
        <div className="dial">
          <span className="caps">Weight</span>
          <div className="dial-row">
            <button onClick={() => setWeight(String(Math.max(0, (Number(weight) || 0) - STEP[unit])))} aria-label="Less weight">
              −
            </button>
            <div className="dial-value">
              <input inputMode="decimal" type="number" value={weight} placeholder="?" onChange={(e) => setWeight(e.target.value)} aria-label="Weight" />
              <span className="unit">{unit}</span>
            </div>
            <button onClick={() => setWeight(String((Number(weight) || 0) + STEP[unit]))} aria-label="More weight">
              +
            </button>
          </div>
          {last ? (
            <div className="tip done-text">{strengthTip(rec, last, unit, range)}</div>
          ) : (
            <div className="hint">{start?.reason}</div>
          )}
          {lib?.equipment === 'barbell' && w > data.settings.barWeight && (
            <div className="hint">
              {perSide(w, data.settings.barWeight)} {unit} per side
            </div>
          )}
          {lib?.equipment === 'dumbbell' && <div className="hint">Per dumbbell</div>}
        </div>
      )}

      {item.tracking === 'check' && session.type === 'hoops' && <div className="big-clock">{fmtClock(liveActiveSec(session, idx, now))}</div>}

      {item.tracking !== 'check' && (
        <div className="dial active">
          <span className="caps">{timedEntry ? 'Seconds' : item.tracking === 'count' ? 'Makes' : 'Reps'}</span>
          <div className="dial-row">
            <button onClick={() => bump(timedEntry ? -5 : -1)} aria-label="Less">
              −
            </button>
            <div className="dial-value">
              <input
                inputMode="numeric"
                type="number"
                value={reps}
                placeholder={timedEntry ? String(sinceSec) : '0'}
                onChange={(e) => setReps(e.target.value)}
                aria-label={timedEntry ? 'Seconds' : 'Reps'}
              />
            </div>
            <button onClick={() => bump(timedEntry ? 5 : 1)} aria-label="More">
              +
            </button>
          </div>
          <div className="hint">
            {isStrength && !timedEntry && `Aim for ${range.min}-${range.max}`}
            {timedEntry && 'The clock fills this in. Adjust if needed.'}
            {item.tracking === 'reps' && `Target ${item.targetReps}${jumpInfo?.eachLeg ? ' per leg' : ''}`}
            {item.tracking === 'count' && 'How many went in'}
          </div>
          {isStrength && item.tracking === 'bodyweight' && last && (
            <div className="tip done-text">
              {last.reps >= range.max ? 'Top of the range: add weight next time' : last.reps < range.min ? 'Under the range: rest a bit longer' : 'In range: keep it up'}
            </div>
          )}
        </div>
      )}

      <div className="wiz-actions">
        <button className="primary big" disabled={!canLog} onClick={log}>
          {item.tracking === 'check' ? (session.type === 'hoops' ? 'Done · next drill' : 'Done') : session.type === 'hoops' ? 'Log it' : 'Log set'}
        </button>
        <button className="text-btn" onClick={() => update(skip(session, Date.now()))}>
          {item.skipped ? 'Skip it for today' : 'Skip for now'}
        </button>
      </div>
    </>
  );
}

function JumpRest({ session, idx, now, massage }: { session: Session; idx: number; now: number; massage: string }) {
  const ll = lastLogged(session);
  if (!ll) return null;
  const sec = (now - Date.parse(ll.set.at)) / 1000;
  if (ll.idx === idx) {
    const over = sec > JUMP_REST_LIMIT_SEC;
    return (
      <div className={`rest-line ${over ? 'over' : ''}`}>
        {over ? `Rest ${fmtClock(sec)}: over 2:00, go now` : `Rest ${fmtClock(sec)} · massage your ${massage} · go before 2:00`}
      </div>
    );
  }
  if (sec < 180 && session.items[idx].sets.length === 0) return <div className="rest-line">No rest between exercises. Go now.</div>;
  return null;
}

function AllDone({ session, update, onFinish }: { session: Session; update: (s: Session) => void; onFinish: () => void }) {
  const dropped = session.items.map((it, i) => [it, i] as const).filter(([it]) => it.dropped && !isComplete(it));
  return (
    <div className="center" style={{ paddingTop: 30 }}>
      <div style={{ fontSize: '3rem' }}>🎉</div>
      <h1>All done</h1>
      <p className="muted">{dropped.length ? `${dropped.length} skipped for today.` : 'Every set is logged.'}</p>
      {dropped.map(([it, i]) => (
        <div key={i} className="plan-row">
          <span>{it.name}</span>
          <button className="link" onClick={() => update(doNow(session, i, Date.now()))}>
            Do it now
          </button>
        </div>
      ))}
      <button className="done-btn" style={{ marginTop: 24, padding: 20, fontSize: '1.3rem' }} onClick={onFinish}>
        Finish and save
      </button>
    </div>
  );
}

function WhatsLeft({
  session,
  now,
  onClose,
  onDoNow,
  onUndo,
}: {
  session: Session;
  now: number;
  onClose: () => void;
  onDoNow: (i: number) => void;
  onUndo: () => void;
}) {
  const cur = currentIndex(session);
  const ll = lastLogged(session);
  let lastGroup = '';
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="row">
          <h2 style={{ fontSize: '1.4rem', margin: 0 }}>What's left</h2>
          {ll && (
            <button className="link small" onClick={onUndo}>
              Undo last entry
            </button>
          )}
        </div>
        <p className="muted small" style={{ marginTop: 4 }}>
          {fmtDayShort(session.startedAt)} · {setsLeft(session)} of {totalSets(session)} left
        </p>
        {session.items.map((it, i) => {
          const header = it.group !== lastGroup ? <div className="caps" style={{ margin: '14px 0 4px' }}>{it.group}</div> : null;
          lastGroup = it.group;
          const doneIt = isComplete(it);
          const state = doneIt ? 'done' : i === cur ? 'now' : it.skipped || it.dropped ? 'skipped' : '';
          const sub = doneIt
            ? it.sets.map((s) => (it.tracking === 'weighted' ? `${s.weight}×${s.reps}` : it.tracking === 'check' ? 'Done' : s.reps)).join(', ')
            : it.dropped
              ? 'Skipped for today'
              : it.skipped
                ? 'Skipped for now'
                : it.tracking === 'check'
                  ? ''
                  : `${it.sets.length}/${it.targetSets} sets`;
          const t = liveActiveSec(session, i, now);
          return (
            <div key={i}>
              {header}
              <div className={`list-row ${state === 'now' ? 'now' : ''}`}>
                <span className={`status ${state}`}>{doneIt ? '✓' : ''}</span>
                <span>
                  <div style={{ fontWeight: 600, color: doneIt ? 'var(--muted)' : undefined }}>{it.name}</div>
                  {sub && <div className="sub">{sub}</div>}
                </span>
                <span className="small" style={{ textAlign: 'right' }}>
                  {state === 'now' ? (
                    <span className="caps accent-text">Now</span>
                  ) : !doneIt ? (
                    <button className="link" onClick={() => onDoNow(i)}>
                      Do now
                    </button>
                  ) : null}
                  {t > 0 && <div className="tiny muted">⏱ {fmtClock(t)}</div>}
                </span>
              </div>
            </div>
          );
        })}
        <button className="primary" style={{ marginTop: 16 }} onClick={onClose}>
          Back
        </button>
      </div>
    </div>
  );
}
