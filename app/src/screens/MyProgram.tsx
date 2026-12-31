import { BRAND_NAME } from '../brand';
import { useMemo, useState } from 'react';
import { LineChart } from '../components/Charts';
import { CheckInIcon, TestIcon, TRAINING_ICON } from '../components/Icons';
import { PhotoCompare, PhotoTile } from '../components/PhotoCompare';
import { formatRun } from '../engine/testScore';
import { bodyWeightPoints } from '../engine/body';
import { dateOf, moveItem, weekFor } from '../engine/coach/adapt';
import { testKindOf } from '../engine/coach/due';
import { PHYSICAL_FITNESS_TEST, TEST_KIND_LABEL } from '../engine/coach/fitnessTestLabels';
import type { TestKind } from '../engine/coach/fitnessTest';
import {
  DAY_NAMES,
  PHASE_LABEL,
  canOfferMove,
  checkInKindFor,
  compareTests,
  comparisonPair,
  currentWeekN,
  deltaText,
  displayWeeks,
  headerLine,
  isProgramComplete,
  itemName,
  itemState,
  makeRestDay,
  moveOptions,
  nextOfKind,
  pointsText,
  postTestDate,
  rawText,
  weekLabel,
  weekRange,
  weekStrip,
  workoutTotals,
  type ItemState,
  type StripCell,
  type TestEvent,
} from '../engine/coach/myProgram';
import { caliPlanLabel, planCaliDrills } from '../engine/coach/caliPlan';
import { pauseProgram, programSummary, resumeProgram } from '../engine/coach/program';
import { answersSummary, explainProgramTemplate } from '../engine/coach/templates';
import { defaultProfile, type CheckInRecord, type FitnessTestRecord, type PlannedWorkout, type ProgramWeek } from '../engine/coach/types';
import { groupByWeek, KIND_LABEL } from '../engine/photoTimeline';
import { convert } from '../engine/session';
import { fmtDate, fmtDayShort, fmtShort, todayLocal } from '../format';
import type { AppData } from '../store';

const EVENT_LABEL: Record<TestEvent, string> = { pushups: 'Push-ups', situps: 'Sit-ups', run: '2-mile run' };
const KIND_RANK: Record<PlannedWorkout['kind'], number> = { test: 0, workout: 1, checkin: 2 };
/** Two rows that open the Progress (history) and Awards (badges) screens. */
function HistoryRows({ onHistory, onBadges }: { onHistory?: () => void; onBadges?: () => void }) {
  if (!onHistory && !onBadges) return null;
  return (
    <div className="mp-links">
      {onHistory && (
        <button className="mp-link-row" onClick={onHistory}>
          <strong>History</strong>
          <span className="muted small">Workouts, charts and records</span>
        </button>
      )}
      {onBadges && (
        <button className="mp-link-row" onClick={onBadges}>
          <strong>Badges</strong>
          <span className="muted small">Streaks and awards</span>
        </button>
      )}
    </div>
  );
}
const STATE_LABEL: Record<ItemState, string> = { done: 'Done', missed: 'Missed', today: 'Today', planned: '' };

function ItemIcon({ item, size = 18 }: { item: Pick<PlannedWorkout, 'kind' | 'type'>; size?: number }) {
  if (item.kind === 'test') return <TestIcon size={size} />;
  if (item.kind === 'checkin' || !item.type) return <CheckInIcon size={size} />;
  const Icon = TRAINING_ICON[item.type];
  return <Icon size={size} />;
}

function StripDot({ cell }: { cell: StripCell }) {
  return (
    <span className={`mp-cell ${cell.state}`} title={cell.label} role="img" aria-label={cell.label}>
      {cell.state === 'rest' ? <span className="mp-rest" /> : <ItemIcon item={{ kind: cell.kind ?? 'workout', type: cell.type }} size={14} />}
    </span>
  );
}

function ConfirmSheet({ title, body, action, onConfirm, onCancel }: { title: string; body: string; action: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="overlay" onClick={onCancel}>
      <div className="sheet" role="alertdialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <h2 style={{ fontSize: '1.3rem' }}>{title}</h2>
        <p className="muted small">{body}</p>
        <button className="primary" onClick={onConfirm}>{action}</button>
        <button className="secondary" style={{ marginTop: 8 }} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** My Program (Requirement 9): the weeks, tests, weigh-ins, photos and answers in one place. This screen may scroll. */
export function MyProgram({
  data,
  onBack,
  onTest,
  onCheckIn,
  onPhotos,
  onEditAnswers,
  onNewProgram,
  onHistory,
  onBadges,
}: {
  data: AppData;
  /** Left out when My plan is a tab: no back link. */
  onBack?: () => void;
  onTest: (kind: TestKind) => void;
  onCheckIn: (weekStart: string, kind: CheckInRecord['kind']) => void;
  onPhotos: () => void;
  onEditAnswers: () => void;
  onNewProgram: () => void;
  /** Open the Progress (history) and Awards (badges) screens. */
  onHistory?: () => void;
  onBadges?: () => void;
}) {
  const { program, coachProfile, settings, sessions, fitnessTests, checkIns, photos, bodyWeights } = data;
  const today = todayLocal();
  const unit = settings.unit;
  const profile = coachProfile ?? defaultProfile(settings.weeklyGoal);
  const stored = useMemo(() => (program ? data.programWeeks.filter((w) => w.programId === program.id) : []), [program, data.programWeeks]);
  const weeks = useMemo(() => displayWeeks(stored, sessions, fitnessTests, checkIns), [stored, sessions, fitnessTests, checkIns]);
  const cali = useMemo(() => planCaliDrills(weeks, profile, today), [weeks, profile, today]);
  const [open, setOpen] = useState<number | null | undefined>(undefined);
  const [moving, setMoving] = useState<{ weekN: number; itemId: string } | null>(null);
  const [confirm, setConfirm] = useState<'pause' | 'resume' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (!program) {
    return (
      <>
        {onBack && <button className="link back" onClick={onBack}>‹ Back</button>}
        <h1>My plan</h1>
        <p className="muted">You don't have a program yet. Your coach can build one around your week.</p>
        <button className="primary" onClick={onNewProgram}>Build a program</button>
        <HistoryRows onHistory={onHistory} onBadges={onBadges} />
      </>
    );
  }

  const cur = weekFor(weeks, today);
  const openN = open === undefined ? currentWeekN(weeks, today) : open;
  const complete = isProgramComplete(program, weeks, fitnessTests, today);
  const paused = program.status === 'paused';
  const explanation = program.explanation ?? explainProgramTemplate(program, stored, profile);
  const post = postTestDate(weeks);
  const nextCheckIn = nextOfKind(weeks, 'checkin', today);
  const nextTest = nextOfKind(weeks, 'test', today);
  const totals = workoutTotals(weeks);
  const pair = comparisonPair(fitnessTests);
  const testsDesc = [...fitnessTests].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const sortedWeights = [...bodyWeights].sort((a, b) => a.date.localeCompare(b.date));
  const lastWeights = sortedWeights.slice(-5).reverse();
  const weightText = (w: (typeof sortedWeights)[number]) => `${Math.round(convert(w.weight, w.unit, unit) * 10) / 10} ${unit}`;
  const latestPhotos = groupByWeek(photos)[0];
  const movingWeek = moving ? weeks.find((w) => w.n === moving.weekN) : undefined;
  const movingItem = movingWeek?.items.find((i) => i.id === moving?.itemId);

  function saveWeek(w: ProgramWeek) {
    data.saveProgramWeek(w);
  }

  function doMove(day: number) {
    if (!movingWeek || !movingItem) return;
    const r = moveItem(movingWeek, movingItem.id, day as 0, profile);
    if (!r.ok) {
      setMsg(r.rule);
      return;
    }
    saveWeek(r.week);
    setMsg(`Moved ${itemName(movingItem)} to ${DAY_NAMES[day]}.`);
    setMoving(null);
  }

  function doRest() {
    if (!movingWeek || !movingItem) return;
    saveWeek(makeRestDay(movingWeek, movingItem.id));
    setMsg(`${DAY_NAMES[movingItem.day]} is now a rest day.`);
    setMoving(null);
  }

  function doPause() {
    data.saveProgram(pauseProgram(program!, stored, today));
    setConfirm(null);
    setMsg('Program paused.');
  }

  function doResume() {
    const r = resumeProgram(program!, stored, profile, sessions, today);
    data.saveProgram(r.program);
    const changed = r.weeks.filter((w, i) => w !== stored[i]);
    if (changed.length) data.saveProgramWeeks(changed);
    const first = changed[0];
    const old = first ? stored.find((w) => w.n === first.n) : undefined;
    const shift = first && old ? Math.round((Date.parse(first.weekStart) - Date.parse(old.weekStart)) / (7 * 86400000)) : 0;
    setConfirm(null);
    setMsg(shift > 0 ? `Program resumed. The remaining weeks start ${shift} week${shift === 1 ? '' : 's'} later.` : 'Program resumed.');
  }

  function itemRow(week: ProgramWeek, it: PlannedWorkout) {
    const state = itemState(week, it, today);
    const date = dateOf(week.weekStart, it.day);
    const due = date <= today;
    return (
      <div key={it.id} className={`mp-item ${state}`} data-item={it.id}>
        <span className="mp-item-icon"><ItemIcon item={it} /></span>
        <span className="mp-item-text">
          <strong>{itemName(it)}</strong>
          <span className="muted tiny">
            {cali.get(it.id) ? `${caliPlanLabel(cali.get(it.id)!)} · ` : ''}
            {fmtDayShort(date)} · {it.minutes} min{it.moved ? ' · moved' : ''}
          </span>
        </span>
        <span className="mp-item-act">
          {STATE_LABEL[state] && <span className={`badge ${state === 'done' ? 'done' : state === 'today' ? 'accent' : ''}`}>{STATE_LABEL[state]}</span>}
          {it.kind === 'test' && !it.done && due && (
            <button className="secondary mp-btn" onClick={() => onTest(testKindOf(it))}>Take Physical Fitness Test</button>
          )}
          {it.kind === 'checkin' && !it.done && due && (
            <button className="secondary mp-btn" onClick={() => onCheckIn(week.weekStart, checkInKindFor(program!, week))}>Check in</button>
          )}
          {canOfferMove(week, it, today) && (
            <button className="link small" aria-label={`Move ${itemName(it)} on ${DAY_NAMES[it.day]}`} onClick={() => setMoving({ weekN: week.n, itemId: it.id })}>Move</button>
          )}
        </span>
      </div>
    );
  }

  function weekRow(w: ProgramWeek) {
    const isCur = cur?.n === w.n;
    const expanded = openN === w.n;
    const items = [...w.items].sort((a, b) => a.day - b.day || KIND_RANK[a.kind] - KIND_RANK[b.kind]);
    return (
      <div key={w.n} className={`mp-week${isCur ? ' current' : ''}`} data-week={w.n}>
        <button className="mp-week-head" aria-expanded={expanded} aria-label={`${weekLabel(w)}, ${weekRange(w)}, ${PHASE_LABEL[w.phase]}`} onClick={() => setOpen(expanded ? null : w.n)}>
          <span className="mp-week-top">
            <strong>{weekLabel(w)}</strong>
            <span className="muted tiny">{weekRange(w)}</span>
            {isCur && <span className="badge accent">This week</span>}
            <span className="mp-phase">{PHASE_LABEL[w.phase]}</span>
          </span>
          <span className="mp-strip">
            {weekStrip(w, today).map((c) => (
              <StripDot key={c.day} cell={c} />
            ))}
          </span>
        </button>
        {expanded && (
          <div className="mp-week-body">
            {w.focus && <p className="muted small" style={{ margin: '0 0 6px' }}>{w.focus}</p>}
            {items.length === 0 && <p className="muted small">Nothing planned this week.</p>}
            {items.map((it) => itemRow(w, it))}
            {w.notes.length > 0 && (
              <ul className="mp-notes">
                {w.notes.map((n, i) => (
                  <li key={i} className="muted tiny">{n}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    );
  }

  const testLine = (t: FitnessTestRecord) =>
    [t.raw.pushups != null ? `${t.raw.pushups} push-ups` : null, t.raw.situps != null ? `${t.raw.situps} sit-ups` : null, t.raw.runSeconds != null ? `${formatRun(t.raw.runSeconds)} run` : null]
      .filter(Boolean)
      .join(' · ');

  const summary = programSummary(program, weeks, sessions, fitnessTests, checkIns);
  const preTest = fitnessTests.find((t) => t.id === summary.preTestId);
  const postTest = fitnessTests.find((t) => t.id === summary.postTestId);

  const sbsCell = (t: FitnessTestRecord | undefined, e: TestEvent) => {
    if (!t) return '–';
    const raw = e === 'run' ? t.raw.runSeconds : t.raw[e];
    const pts = t.points ? ` (${t.points[e]} pts)` : '';
    return `${rawText(e, raw)}${raw == null ? '' : pts}`;
  };

  return (
    <div className="mp">
      {onBack && <button className="link back" onClick={onBack}>‹ Back</button>}
      <h1>My plan</h1>
      <p className="mp-line" style={{ margin: '2px 0' }}>{headerLine(program, weeks, today)}</p>
      <HistoryRows onHistory={onHistory} onBadges={onBadges} />
      {cur?.focus && !complete && <p className="muted small" style={{ margin: '2px 0' }}>{cur.focus}</p>}
      <p className="muted small" style={{ margin: '2px 0' }}>
        Starts {fmtDayShort(program.startDate)}
        {post ? ` · Post-test ${fmtDayShort(post)}` : ''}
      </p>
      <p className="muted tiny mp-dates" style={{ margin: '2px 0 8px' }}>
        Today {fmtDayShort(today)}
        {nextCheckIn ? ` · Next check-in ${nextCheckIn.due ? 'due now' : fmtDayShort(nextCheckIn.date)}` : ''}
        {nextTest ? ` · Next Physical Fitness Test ${nextTest.due ? 'due now' : fmtDayShort(nextTest.date)}` : ''}
      </p>
      {explanation && <p className="small mp-why">{explanation}</p>}
      {paused && <p className="mp-banner small" role="status">Paused since {program.pausedAt ? fmtDayShort(program.pausedAt) : 'today'}. Resume to shift the remaining weeks.</p>}
      {!complete && (
        <button className={paused ? 'primary' : 'secondary'} onClick={() => setConfirm(paused ? 'resume' : 'pause')}>
          {paused ? 'Resume program' : 'Pause program'}
        </button>
      )}
      {msg && <p className="small mp-msg" role="status">{msg}</p>}

      {complete && (
        <section className="card accent mp-complete" aria-label="Program complete" style={{ marginTop: 14 }}>
          <h2 style={{ fontSize: '1.3rem', margin: '0 0 4px' }}>Program complete</h2>
          <p className="small" style={{ margin: '0 0 10px' }}>
            {totals.finished} of {totals.planned} workouts finished
          </p>
          <div className="caps">{PHYSICAL_FITNESS_TEST}</div>
          {preTest || postTest ? (
            <div className="mp-sbs">
              <span />
              <strong className="small">Pre-test</strong>
              <strong className="small">Post-test</strong>
              {(['pushups', 'situps', 'run'] as const).map((e) => (
                <div key={e} style={{ display: 'contents' }}>
                  <span className="muted small">{EVENT_LABEL[e]}</span>
                  <span className="small">{sbsCell(preTest, e)}</span>
                  <span className="small">{sbsCell(postTest, e)}</span>
                </div>
              ))}
              {(preTest?.points || postTest?.points) && (
                <>
                  <span className="muted small">Total points</span>
                  <span className="small">{preTest?.points ? `${preTest.points.total} of 300` : '–'}</span>
                  <span className="small">{postTest?.points ? `${postTest.points.total} of 300` : '–'}</span>
                </>
              )}
            </div>
          ) : (
            <p className="muted small">No pre-test or post-test was recorded for this program.</p>
          )}
          {!postTest && preTest && <p className="muted tiny">The post-test was not taken.</p>}
          {sortedWeights.length > 0 && (
            <>
              <div className="caps" style={{ marginTop: 12 }}>Weigh-ins</div>
              <p className="small" style={{ margin: '4px 0' }}>
                First {weightText(sortedWeights[0])} ({fmtShort(sortedWeights[0].date)})
                {sortedWeights.length > 1 && <> · Last {weightText(sortedWeights[sortedWeights.length - 1])} ({fmtShort(sortedWeights[sortedWeights.length - 1].date)})</>}
              </p>
            </>
          )}
          {photos.length > 0 && (
            <>
              <div className="caps" style={{ marginTop: 12 }}>Photos</div>
              <PhotoCompare photos={photos} onOpen={() => onPhotos()} />
            </>
          )}
          <button className="primary" style={{ marginTop: 14 }} onClick={onNewProgram}>Build a new program</button>
        </section>
      )}

      <div className="caps section-title">Weeks</div>
      {weeks.map(weekRow)}

      <div className="caps section-title">Physical Fitness Tests</div>
      {pair && (
        <div className="card mp-compare" aria-label="Start versus latest">
          <div className="small" style={{ fontWeight: 700 }}>
            Start ({fmtShort(pair.start.date)}) vs latest ({fmtShort(pair.latest.date)})
          </div>
          {compareTests(pair.start, pair.latest).events.map((e) => (
            <div key={e.event} className="mp-cmp-row">
              <span className="small">{EVENT_LABEL[e.event]}</span>
              <span className="small mp-cmp-vals">
                {rawText(e.event, e.start)} → {rawText(e.event, e.latest)}
              </span>
              <span className="small mp-cmp-delta">
                {e.delta == null ? '–' : deltaText(e.event, e.delta)}
                {e.pointsDelta != null && <span className="muted tiny"> · {pointsText(e.pointsDelta)}</span>}
              </span>
            </div>
          ))}
          {(() => {
            const c = compareTests(pair.start, pair.latest);
            return c.totalDelta == null ? null : (
              <div className="mp-cmp-row">
                <span className="small">Total</span>
                <span className="small mp-cmp-vals">
                  {pair.start.points?.total} → {pair.latest.points?.total}
                </span>
                <span className="small mp-cmp-delta">{pointsText(c.totalDelta)}</span>
              </div>
            );
          })()}
        </div>
      )}
      {!pair && fitnessTests.length === 1 && <p className="muted small">Take another Physical Fitness Test to see a comparison.</p>}
      {fitnessTests.length === 0 && <p className="muted small">No Physical Fitness Tests yet.</p>}
      {testsDesc.map((t) => (
        <div key={t.id} className="entry mp-test" data-test={t.id}>
          <div className="row">
            <strong>{fmtDate(t.date)}</strong>
            <span className="badge accent">{TEST_KIND_LABEL[t.kind]}</span>
          </div>
          <div className="small">{testLine(t) || 'No results'}</div>
          {t.points ? (
            <div className="muted small">
              Points: {t.points.pushups} · {t.points.situps} · {t.points.run} · Total {t.points.total} of 300
            </div>
          ) : (
            <div className="muted small">Raw results only</div>
          )}
        </div>
      ))}

      <div className="caps section-title">Body weight ({unit})</div>
      <LineChart points={bodyWeightPoints(bodyWeights, unit)} unit={` ${unit}`} />
      {lastWeights.map((b) => (
        <div key={b.id} className="plan-row">
          <span>{fmtDate(b.date)}</span>
          <strong>{weightText(b)}</strong>
        </div>
      ))}

      <div className="caps section-title">Photos</div>
      {latestPhotos ? (
        <>
          <div className="pp-week-head">
            <span>Week of {fmtShort(latestPhotos.weekStart)}</span>
            <span className="pp-badge">{KIND_LABEL[latestPhotos.kind]}</span>
          </div>
          <div className="pp-grid">
            {latestPhotos.photos.slice(0, 3).map((p) => (
              <PhotoTile key={p.id} photo={p} className="pp-thumb" showLabel onOpen={() => onPhotos()} />
            ))}
          </div>
          <button className="secondary" style={{ marginTop: 10 }} onClick={onPhotos}>Open photos</button>
        </>
      ) : (
        <p className="muted small">No photos yet. Add them in a weekly check-in.</p>
      )}

      <div className="caps section-title">My answers</div>
      {coachProfile ? (
        <ul className="mp-answers">
          {answersSummary(coachProfile).map((l, i) => (
            <li key={i} className="small">{l}</li>
          ))}
        </ul>
      ) : (
        <p className="muted small">No saved answers yet.</p>
      )}
      <button className="secondary" onClick={onEditAnswers}>Edit answers</button>

      <p className="muted tiny" style={{ marginTop: 18 }}>{BRAND_NAME} is a tracking tool and doesn't give medical advice.</p>

      {confirm === 'pause' && (
        <ConfirmSheet
          title="Pause your program?"
          body="Your weeks stay as they are. When you resume, the remaining weeks and the post-test move later by the weeks you were away."
          action="Pause"
          onConfirm={doPause}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === 'resume' && (
        <ConfirmSheet
          title="Resume your program?"
          body="The remaining weeks and the post-test move later by the weeks you were paused."
          action="Resume"
          onConfirm={doResume}
          onCancel={() => setConfirm(null)}
        />
      )}
      {movingWeek && movingItem && (
        <div className="overlay" onClick={() => setMoving(null)}>
          <div className="sheet" role="dialog" aria-label="Move workout" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem', marginBottom: 2 }}>Move {itemName(movingItem)}</h2>
            <p className="muted small" style={{ marginTop: 0 }}>
              Now on {DAY_NAMES[movingItem.day]}, {fmtShort(dateOf(movingWeek.weekStart, movingItem.day))}. Pick a day this week.
            </p>
            {moveOptions(movingWeek, movingItem, profile, today).map((o) => (
              <button key={o.day} className={`mp-move-row${o.ok ? '' : ' no'}`} disabled={!o.ok} aria-label={`${DAY_NAMES[o.day]}${o.ok ? '' : ` not available: ${o.rule}`}`} onClick={() => doMove(o.day)}>
                <strong>{DAY_NAMES[o.day]}, {fmtShort(o.date)}</strong>
                {!o.ok && <span className="muted tiny">{o.rule}</span>}
              </button>
            ))}
            <button className="secondary" style={{ marginTop: 10 }} onClick={doRest}>Make it a rest day</button>
            <button className="link" style={{ marginTop: 6 }} onClick={() => setMoving(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
