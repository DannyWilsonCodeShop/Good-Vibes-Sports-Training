import { useEffect, useMemo, useRef, useState } from 'react';
import { REST_WEEK, TOTAL_WEEKS, weekDays } from '../data/plyometrics';
import { EXERCISE_BY_ID } from '../data/exercises';
import { LineChart, Sparkline, WeekBars } from '../components/Charts';
import { durationPoints, exerciseEntries, exerciseSummaries, heightPoints, sessionsOf, sprintPoints } from '../engine/progress';
import { bodyWeightPoints } from '../engine/body';
import { convert, jumpProgress } from '../engine/session';
import { BodyWeightSheet } from './BodyWeightSheet';
import type { Session } from '../engine/types';
import { allWeeklyStats, goalStreak } from '../engine/awards';
import { weeklyStats } from '../engine/weekly';
import { GOALS } from '../engine/weightEngine';
import { fmtClock, fmtDate, fmtDayShort, fmtMinutes } from '../format';
import type { AppData } from '../store';
import { HeightForm, WeekStrip } from './JumpSetup';
import { caliTotalReps } from '../engine/calisthenics';
import { groupLabel } from '../data/calisthenics';
import { setText } from './Summary';
import { RunSummary } from '../run/RunSummary';
import { OpenPlayDetails } from '../components/OpenPlayDetails';
import { YogaDetails } from '../components/YogaDetails';
import { yogaPosesDone } from '../engine/yoga';
import { distanceIn, paceSec } from '../engine/run';

// ---------------------------------------------------------------- one exercise

export function ExerciseProgress({ data, exKey, onBack, backLabel }: { data: AppData; exKey: string; onBack: () => void; backLabel: string }) {
  const unit = data.settings.unit;
  const ex = EXERCISE_BY_ID[exKey];
  const weighted = ex?.tracking === 'weighted';
  const entries = exerciseEntries(data.sessions, exKey, unit);
  const first = entries[0];
  const latest = entries[entries.length - 1];
  const pick = (e: (typeof entries)[number]) => (weighted ? e.workingWeight : e.bestReps);
  const gain = latest ? pick(latest) - pick(first) : 0;
  const weeks = latest ? Math.max(1, Math.round((Date.parse(latest.date) - Date.parse(first.date)) / (7 * 86400_000))) : 0;
  const avgTime = entries.length ? entries.reduce((n, e) => n + e.activeSec, 0) / entries.length : 0;

  // A workout is a PR when one of its sets beats the best set from earlier workouts.
  let best: { weight: number; reps: number } | null = null;
  const prDates = new Set<string>();
  for (const e of entries) {
    const top = e.sets.reduce((a, s) => (s.weight > a.weight || (s.weight === a.weight && s.reps > a.reps) ? s : a), e.sets[0]);
    if (best && (top.weight > best.weight || (top.weight === best.weight && top.reps > best.reps))) prDates.add(e.date);
    if (!best || top.weight > best.weight || (top.weight === best.weight && top.reps > best.reps)) best = top;
  }

  return (
    <>
      <button className="link back" onClick={onBack}>
        ‹ {backLabel}
      </button>
      <h1>{ex?.name ?? exKey}</h1>
      <p className="muted small" style={{ marginTop: 0 }}>
        {weighted ? 'Working weight' : 'Best reps'}
        {first ? ` · since ${fmtDate(first.date)}` : ''}
      </p>
      <LineChart points={entries.map((e) => ({ date: e.date, value: pick(e) }))} unit={weighted ? ` ${unit}` : ''} />
      {latest && (
        <div className="gain">
          <strong>
            {gain >= 0 ? '+' : ''}
            {gain}
            {weighted ? ` ${unit}` : ' reps'}
          </strong>
          <span className="muted small">
            in {weeks} week{weeks === 1 ? '' : 's'} · avg {fmtClock(avgTime)} per workout
          </span>
        </div>
      )}
      {entries.length === 0 && <p className="muted small">No workouts with this exercise yet.</p>}
      {[...entries].reverse().map((e) => (
        <div key={e.date} className="entry">
          <div className="row">
            <strong>{fmtDate(e.date)}</strong>
            {prDates.has(e.date) && <span className="badge done">PR</span>}
          </div>
          <div className="muted small">
            {e.sets.map((s) => (weighted ? `${s.weight}×${s.reps}` : `${s.reps}`)).join(', ')}
            {weighted ? '' : ' reps'} · ⏱ {fmtClock(e.activeSec)}
            {e.goal ? ` · ${GOALS[e.goal].label}` : ''}
          </div>
        </div>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- one workout

export function SessionDetail({ data, session, onBack }: { data: AppData; session: Session; onBack: () => void }) {
  return (
    <>
      <button className="link back" onClick={onBack}>
        ‹ Progress
      </button>
      <h1>{session.title}</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {fmtDate(session.startedAt)} · {new Date(session.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} ·{' '}
        {fmtMinutes(session.durationSec ?? 0)}
      </p>
      {session.type === 'run' && <RunSummary session={session} />}
      <OpenPlayDetails session={session} />
      <YogaDetails session={session} />
      {(session.type === 'yoga' ? [] : session.items)
        .filter((it) => it.sets.length > 0 || it.activeSec > 0)
        .map((it, i) => (
          <div key={i} className="entry">
            <div className="row">
              <strong>{it.name}</strong>
              <span className="muted tiny">⏱ {fmtClock(it.activeSec)}</span>
            </div>
            <div className="muted small">
              {groupLabel(it.group)} · {it.sets.length ? setText(session, it) : 'Skipped'}
            </div>
          </div>
        ))}
      <button
        className="text-btn danger"
        style={{ marginTop: 20 }}
        onClick={() => {
          if (confirm(`Delete ${session.title} on ${fmtDate(session.startedAt)}?`)) {
            data.deleteSession(session);
            onBack();
          }
        }}
      >
        Delete this workout
      </button>
    </>
  );
}

// ---------------------------------------------------------------- tab

function WorkoutLog({ sessions, onOpen, empty = 'No workouts yet.' }: { sessions: Session[]; onOpen: (s: Session) => void; empty?: string }) {
  const [all, setAll] = useState(false);
  const sorted = sessions.filter((s) => s.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const shown = all ? sorted : sorted.slice(0, 6);
  return (
    <>
      <div className="caps section-title">Workouts</div>
      {sorted.length === 0 && <p className="muted small">{empty}</p>}
      {shown.map((s) => (
        <button key={s.id} className="ex-row" style={{ gridTemplateColumns: '1fr auto 12px' }} onClick={() => onOpen(s)}>
          <span>
            <strong>{fmtDate(s.startedAt)}</strong>
            <div className="muted small">
              {s.title}
              {s.goal ? ` · ${GOALS[s.goal].label}` : ''}
            </div>
          </span>
          <span className="muted small">
            {fmtMinutes(s.durationSec ?? 0)}
            {s.type === 'calisthenics' ? ` · ${caliTotalReps(s)} reps` : ''}
            {s.type === 'yoga' ? ` · ${yogaPosesDone(s)} poses` : ''}
          </span>
          <span className="muted">›</span>
        </button>
      ))}
      {sorted.length > 6 && (
        <p className="center">
          <button className="link" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `See all ${sorted.length}`}
          </button>
        </p>
      )}
    </>
  );
}

export function ProgressTab({
  data,
  initial,
  onExercise,
  onSession,
}: {
  data: AppData;
  initial?: 'strength' | 'jump' | 'hoops' | 'run' | 'calisthenics';
  onExercise: (key: string) => void;
  onSession: (s: Session) => void;
}) {
  const [seg, setSeg] = useState<'strength' | 'jump' | 'hoops' | 'run' | 'calisthenics' | 'yoga' | 'body'>(initial ?? 'strength');
  const chipRow = useRef<HTMLDivElement>(null);
  // Keep the active chip visible in the sideways-scrolling selector.
  useEffect(() => {
    const el = chipRow.current?.querySelector<HTMLElement>('button.active');
    if (el && chipRow.current) {
      const row = chipRow.current;
      row.scrollLeft = Math.max(0, el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2);
    }
  }, [seg]);
  const { sessions, settings } = data;
  const stats = weeklyStats(sessions, settings.weeklyGoal, new Date(), 12);
  const met = stats.filter((s) => s.met).length;
  const s = useMemo(() => goalStreak(allWeeklyStats(sessions, settings.weeklyGoal, new Date())).current, [sessions, settings.weeklyGoal]);
  const summaries = exerciseSummaries(sessions, settings.unit);

  return (
    <>
      <h1>Progress</h1>

      {!initial && (
        <>
          <div className="row" style={{ marginTop: 14 }}>
            <div className="caps">Workouts per week · goal {settings.weeklyGoal}</div>
            <div className={`small ${s > 0 ? 'gold-text' : 'done-text'}`} style={{ fontWeight: 700 }}>
              {s > 0 ? `${s}-week streak` : `${met} of 12 met`}
            </div>
          </div>
          <div style={{ height: 8 }} />
          <WeekBars stats={stats} />
        </>
      )}

      <div className="segmented chip-row" ref={chipRow} style={{ margin: '8px 0 6px' }}>
        {(
          [
            ['strength', 'Strength'],
            ['jump', 'Plyo'],
            ['hoops', 'Hoops'],
            ['run', 'Run'],
            ['calisthenics', 'Cali'],
            ['yoga', 'Yoga'],
            ['body', 'Body'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={seg === id ? 'active' : ''} onClick={() => setSeg(id)}>
            <strong>{label}</strong>
          </button>
        ))}
      </div>

      {seg === 'strength' && (
        <>
          <div className="caps section-title">Exercises</div>
          {summaries.length === 0 && <p className="muted small">Finish a strength workout to see your exercises here.</p>}
          {summaries.map((e) => (
            <button key={e.key} className="ex-row" onClick={() => onExercise(e.key)}>
              <span>
                <strong>{e.name}</strong>
                <div className="muted tiny">Last: {fmtDate(e.lastDate)}</div>
              </span>
              <Sparkline values={e.series} />
              <span style={{ textAlign: 'right' }}>
                <strong>{e.weighted ? `${e.latest} ${settings.unit}` : `${e.latest} reps`}</strong>
                <div className="tiny done-text">
                  {e.change >= 0 ? '+' : ''}
                  {e.change}
                </div>
              </span>
              <span className="muted">›</span>
            </button>
          ))}
          <WorkoutLog sessions={sessionsOf(sessions, 'strength')} onOpen={onSession} />
        </>
      )}

      {seg === 'jump' && <JumpProgress data={data} onSession={onSession} />}

      {seg === 'body' && <BodyProgress data={data} />}

      {seg === 'run' && (
        <>
          <div className="caps section-title">Distance per run</div>
          <LineChart points={sessionsOf(sessions, 'run').filter((s) => s.runData).map((s) => ({ date: s.startedAt, value: Math.round(distanceIn(s.runData!) * 100) / 100 }))} unit={` ${settings.runUnit ?? (settings.unit === 'kg' ? 'km' : 'mi')}`} />
          <div className="caps section-title">Average pace (minutes per {settings.runUnit ?? (settings.unit === 'kg' ? 'km' : 'mi')})</div>
          <LineChart
            points={sessionsOf(sessions, 'run')
              .filter((s) => s.runData && paceSec(s.runData.distanceM, s.durationSec ?? 0, s.runData.unit))
              .map((s) => ({ date: s.startedAt, value: Math.round((paceSec(s.runData!.distanceM, s.durationSec ?? 0, s.runData!.unit)! / 60) * 100) / 100 }))}
          />
          <WorkoutLog sessions={sessionsOf(sessions, 'run')} onOpen={onSession} />
        </>
      )}

      {seg === 'calisthenics' && <WorkoutLog sessions={sessionsOf(sessions, 'calisthenics')} onOpen={onSession} empty="No calisthenics workouts yet." />}

      {seg === 'yoga' && <WorkoutLog sessions={sessionsOf(sessions, 'yoga')} onOpen={onSession} empty="No yoga sessions yet." />}

      {seg === 'hoops' && (
        <>
          <div className="caps section-title">Sprints · average 17s time (seconds)</div>
          <LineChart points={sprintPoints(sessions)} unit="s" />
          <div className="caps section-title">Session length (minutes)</div>
          <LineChart points={durationPoints(sessionsOf(sessions, 'hoops'))} unit="m" />
          <WorkoutLog sessions={sessionsOf(sessions, 'hoops')} onOpen={onSession} />
        </>
      )}
    </>
  );
}

function BodyProgress({ data }: { data: AppData }) {
  const unit = data.settings.unit;
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState(false);
  const pts = bodyWeightPoints(data.bodyWeights, unit);
  const sorted = [...data.bodyWeights].sort((a, b) => b.date.localeCompare(a.date));
  const shown = all ? sorted : sorted.slice(0, 5);
  return (
    <>
      <div className="caps section-title">Body weight ({unit})</div>
      <LineChart points={pts} unit={` ${unit}`} />
      {sorted.length === 0 && <p className="muted small">No weights logged yet.</p>}
      <button className="secondary" onClick={() => setAdding(true)}>
        Add weight
      </button>
      {shown.map((b) => (
        <div key={b.id} className="plan-row">
          <span>{fmtDate(b.date)}</span>
          <span>
            <strong>
              {Math.round(convert(b.weight, b.unit, unit) * 10) / 10} {unit}
            </strong>{' '}
            <button
              className="link danger small"
              aria-label={`Delete weight on ${fmtDate(b.date)}`}
              onClick={() => confirm(`Delete ${b.weight} ${b.unit} on ${fmtDate(b.date)}?`) && data.deleteBodyWeight(b)}
            >
              ✕
            </button>
          </span>
        </div>
      ))}
      {sorted.length > 5 && (
        <p className="center">
          <button className="link" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `See all ${sorted.length}`}
          </button>
        </p>
      )}
      {adding && <BodyWeightSheet data={data} onClose={() => setAdding(false)} />}
    </>
  );
}

function JumpProgress({ data, onSession }: { data: AppData; onSession: (s: Session) => void }) {
  const { sessions, heights, settings } = data;
  const [logging, setLogging] = useState(false);
  const pts = heightPoints(heights);
  const run = settings.jumpRun;
  const jumpSessions = sessionsOf(sessions, 'jump').filter((s) => (s.run ?? 1) === run);
  const weeks = Array.from({ length: TOTAL_WEEKS }, (_, i) => TOTAL_WEEKS - i).filter((w) => w !== REST_WEEK && jumpSessions.some((s) => s.week === w));
  const gain = pts.length ? Math.round((pts[pts.length - 1].value - pts[0].value) * 10) / 10 : 0;

  return (
    <>
      <div className="caps section-title">Vertical jump (inches)</div>
      <LineChart points={pts} unit={'"'} />
      {pts.length > 0 && (
        <div className="gain">
          <strong>
            {gain >= 0 ? '+' : ''}
            {gain}"
          </strong>
          <span className="muted small">
            since {fmtDate(pts[0].date)} · now {pts[pts.length - 1].value}"
          </span>
        </div>
      )}
      {logging ? (
        <HeightForm data={data} onDone={() => setLogging(false)} />
      ) : (
        <button className="secondary" onClick={() => setLogging(true)}>
          Log vertical jump
        </button>
      )}

      <div className="caps section-title">15-week program</div>
      <WeekStrip done={jumpProgress(sessions, run)} />
      {weeks.map((w) => {
        const ss = jumpSessions.filter((s) => s.week === w);
        const total = weekDays(w).length;
        return (
          <div key={w} className="entry">
            <div className="row">
              <strong>Week {w}</strong>
              <span className={`small ${ss.length < total ? 'accent-text' : 'done-text'}`}>
                {ss.length} of {total} days
              </span>
            </div>
            <div className="small">
              {ss.map((s, i) => (
                <button key={s.id} className="link small" style={{ padding: 0 }} onClick={() => onSession(s)}>
                  {fmtDayShort(s.startedAt)}
                  {i < ss.length - 1 ? ', ' : ''}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {heights.length > 0 && (
        <>
          <div className="caps section-title">Height log</div>
          {[...heights]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((h) => (
              <div key={h.id} className="plan-row">
                <span>{fmtDate(h.date)}</span>
                <span>
                  <strong>{h.inches}"</strong>{' '}
                  <button className="link danger small" onClick={() => confirm(`Delete ${h.inches}" on ${fmtDate(h.date)}?`) && data.deleteHeight(h)}>
                    ✕
                  </button>
                </span>
              </div>
            ))}
        </>
      )}
    </>
  );
}
