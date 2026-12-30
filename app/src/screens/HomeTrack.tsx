import { useMemo, useState } from 'react';
import { unlockAudio } from '../coach/audio';
import { CheckIcon, ChevronRightIcon } from '../components/Icons';
import { BRAND_NAME } from '../brand';
import { planCaliDrills } from '../engine/coach/caliPlan';
import { testKindOf } from '../engine/coach/due';
import type { TestKind } from '../engine/coach/fitnessTest';
import { checkInKindFor, displayWeeks } from '../engine/coach/myProgram';
import { defaultProfile, type CheckInRecord, type PlannedWorkout } from '../engine/coach/types';
import { playMs } from '../engine/openplay';
import type { DistUnit } from '../engine/run';
import type { TrainingType } from '../engine/types';
import { isComplete } from '../engine/wizard';
import { fmtMinutes, todayLocal } from '../format';
import type { AppData } from '../store';
import {
  DAY_SHORT,
  greetingFor,
  homeState,
  nextLine,
  programProgress,
  progressLabels,
  resultDetail,
  rowDetail,
  rowName,
  trackRows,
  weekLine,
  weekdayOf,
  type DetailCtx,
  type HomeState,
  type TrackRow,
} from './homeState';
import { nextDay } from './StrengthSetup';

/** The six training types of the "Do something else today" list, in the order the wheel had. */
export const TYPE_CHOICES: { type: TrainingType; name: string; photo: string }[] = [
  { type: 'strength', name: 'Strength Training', photo: '/categories/strength-training.webp' },
  { type: 'jump', name: 'Plyometrics', photo: '/categories/plyometrics.webp' },
  { type: 'calisthenics', name: 'Calisthenics', photo: '/categories/calisthenics.webp' },
  { type: 'yoga', name: 'Yoga', photo: '/categories/yoga.webp' },
  { type: 'hoops', name: 'Basketball', photo: '/categories/basketball.webp' },
  { type: 'run', name: 'Outdoor Run', photo: '/categories/outdoor-run.webp' },
];

/** A bottom sheet with the six training types and their pictures. */
export function TypePicker({ onPick, onClose }: { onPick: (t: TrainingType) => void; onClose: () => void }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Pick a workout" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <h2 style={{ fontSize: '1.3rem', marginBottom: 8 }}>Do something else today</h2>
        <div className="hp-types">
          {TYPE_CHOICES.map((c) => (
            <button key={c.type} className="hp-type" data-type={c.type} onClick={() => onPick(c.type)}>
              <img src={c.photo} alt="" width={72} height={48} />
              <span className="hp-type-name">{c.name}</span>
              <ChevronRightIcon size={18} />
            </button>
          ))}
        </div>
        <button className="link" style={{ marginTop: 8 }} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function Node({ state }: { state: 'done' | 'today' | 'upcoming' | 'missed' }) {
  return <span className={`tl-node ${state}`}>{state === 'done' && <CheckIcon size={14} strokeWidth={3.4} />}</span>;
}

export function HomeTrack({
  data,
  onStartPlanned,
  onTest,
  onCheckIn,
  onSetup,
  onSetupPlan,
  onMyPlan,
  onResume,
  onFinish,
  onDiscard,
}: {
  data: AppData;
  onStartPlanned: (item: PlannedWorkout) => void;
  onTest: (kind: TestKind) => void;
  onCheckIn: (weekStart: string, kind: CheckInRecord['kind']) => void;
  /** Opens a training type's setup screen (what the wheel's open button did). */
  onSetup: (t: TrainingType, dayName?: string) => void;
  /** "Start setup": opens the plan setup. */
  onSetupPlan: () => void;
  onMyPlan: () => void;
  onResume: () => void;
  onFinish: () => void;
  onDiscard: () => void;
}) {
  const { program, programWeeks, sessions, fitnessTests, checkIns, settings, plans, active, coachProfile } = data;
  const today = todayLocal();
  const now = new Date();
  const state: HomeState = useMemo(
    () => homeState(program, programWeeks, sessions, fitnessTests, checkIns, today),
    [program, programWeeks, sessions, fitnessTests, checkIns, today],
  );
  const mine = useMemo(() => (program ? programWeeks.filter((w) => w.programId === program.id) : []), [program, programWeeks]);
  const ctx: DetailCtx = useMemo(() => {
    const shown = displayWeeks(mine, sessions, fitnessTests, checkIns);
    const cali = planCaliDrills(shown, coachProfile ?? defaultProfile(settings.weeklyGoal), today);
    const firstStrength = state.items.find((i) => i.kind === 'workout' && i.type === 'strength' && !i.done);
    return {
      sessions,
      tests: fitnessTests,
      cali,
      runUnit: (settings.runUnit ?? (settings.unit === 'kg' ? 'km' : 'mi')) as DistUnit,
      strength: firstStrength && plans.length ? { itemId: firstStrength.id, day: nextDay(plans, sessions).name } : undefined,
    };
  }, [mine, sessions, fitnessTests, checkIns, coachProfile, settings, plans, state.items, today]);

  const [picker, setPicker] = useState(false);
  // `pending` is a type (or planned item) tapped while a workout is active; discarding then starts it.
  const [pending, setPending] = useState<{ type: TrainingType; item?: PlannedWorkout } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const closeAll = () => {
    setSheet(false);
    setConfirm(false);
    setPending(null);
  };
  const done = active ? active.items.filter(isComplete).length : 0;
  const progress = !active
    ? ''
    : active.mode === 'openplay' && active.openPlay
      ? `Open play · ${fmtMinutes(Math.round(playMs(active.openPlay, Date.now()) / 1000))}`
      : active.type === 'run'
        ? 'Run in progress'
        : active.mode === 'yoga'
          ? 'Yoga in progress'
          : `${done} of ${active.items.length} done`;
  const resume = () => {
    closeAll();
    unlockAudio();
    onResume();
  };
  const finish = () => {
    closeAll();
    onFinish();
  };
  const discard = () => {
    const t = pending;
    closeAll();
    onDiscard();
    if (t?.item) onStartPlanned(t.item);
    else if (t) onSetup(t.type);
  };
  const pick = (t: TrainingType) => {
    setPicker(false);
    if (active) {
      setPending({ type: t });
      setSheet(true);
    } else onSetup(t);
  };
  const start = (item: PlannedWorkout) => {
    if (item.kind === 'test') return onTest(testKindOf(item));
    if (item.kind === 'checkin') return state.week && program ? onCheckIn(state.week.weekStart, checkInKindFor(program, state.week)) : undefined;
    if (!item.type) return;
    if (active) {
      setPending({ type: item.type, item });
      setSheet(true);
    } else onStartPlanned(item);
  };

  const header = (
    <>
      <img className="logo hp-logo" src="/logo.png" alt={BRAND_NAME} />
      <h1 className="hp-hello">{greetingFor(now.getHours(), data.firstName)}</h1>
    </>
  );
  const activeCard = active && (
    <div className="hp-active" role="status" aria-label="Workout in progress">
      <div className="hp-active-text">
        <strong>{active.title}</strong>
        <span className="muted tiny">{progress}</span>
      </div>
      <button className="hp-active-btn" onClick={resume}>
        Resume
      </button>
      <button className="link hp-active-link" onClick={finish}>
        Finish
      </button>
      <button className="link hp-active-link muted" onClick={() => setConfirm(true)}>
        Discard
      </button>
    </div>
  );
  const elseLink = (
    <button className="hp-else" onClick={() => setPicker(true)}>
      Do something else today
    </button>
  );

  let body;
  if (state.kind === 'none' || !program) {
    body = (
      <>
        <div className="hp-setup-card">
          <div className="hp-card-name hp-setup-title">Set up your plan</div>
          <div className="hp-card-detail">A few questions, then a plan built around your week.</div>
          <button className="hp-start" onClick={onSetupPlan}>
            Start setup
          </button>
        </div>
        {elseLink}
      </>
    );
  } else {
    const rows = trackRows(state, today);
    const labels = progressLabels(program, mine);
    const frac = programProgress(program, mine, today);
    // The teal part of the line runs from the top to the last finished node.
    const lastDone = rows.reduce((n, r, i) => (r.state === 'done' ? i : n), -1);
    const upNextShown = rows.some((r) => r.kind === 'item' && r.upNext);
    const row = (r: TrackRow, i: number) => {
      const cls = `tl-row${i === 0 ? ' first' : ''}${i === rows.length - 1 ? ' last' : ''}${i <= lastDone ? ' up' : ''}${i < lastDone ? ' down' : ''}`;
      if (r.kind === 'card') {
        const it = r.item;
        const dayIdx = state.week ? (it ? it.day : weekdayOf(today)) : weekdayOf(today);
        const label = `TODAY · ${DAY_SHORT[dayIdx].toUpperCase()}`;
        let name = 'Rest day';
        let detail = state.paused ? 'Your plan is paused' : state.next ? nextLine(state.next) : 'Nothing planned';
        let extra: string | null = null;
        let go: (() => void) | null = null;
        if (state.kind === 'planned' && it) {
          name = rowName(it);
          detail = rowDetail(it, ctx);
          go = () => start(it);
        } else if (state.kind === 'done' && it) {
          name = 'Done for today';
          const res = resultDetail(it, ctx).replace(/^Done( · )?/, '');
          detail = res ? `${rowName(it)} · ${res}` : rowName(it);
          extra = !upNextShown && state.next ? nextLine(state.next) : null;
        }
        return (
          <li key={`card-${i}`} className={`${cls} card-row`} data-state={state.kind}>
            <Node state={r.state} />
            <div className="hp-card" aria-label="Today">
              <div className="hp-card-label">{label}</div>
              <div className="hp-card-name">{name}</div>
              <div className="hp-card-detail">{detail}</div>
              {extra && <div className="hp-card-detail hp-card-extra">{extra}</div>}
              {go && (
                <button className="hp-start" onClick={go}>
                  START
                </button>
              )}
              {state.paused && (
                <button className="link hp-resume" onClick={onMyPlan}>
                  Resume
                </button>
              )}
            </div>
          </li>
        );
      }
      const it = r.item;
      const detail = r.state === 'missed' ? 'Missed' : rowDetail(it, ctx);
      return (
        <li key={it.id} className={`${cls} ${r.state}`} data-item={it.id}>
          <Node state={r.state} />
          <div className="tl-text">
            <span className="tl-name">
              {DAY_SHORT[it.day]} · {rowName(it)}
            </span>
            <span className="tl-detail">{detail}</span>
          </div>
          {r.upNext && <span className="tl-tag">Up next</span>}
        </li>
      );
    };
    body = (
      <>
        <div className="hp-weekline">{weekLine(program, mine, today)}</div>
        <div className="hp-bar" role="progressbar" aria-label="Program progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frac * 100)}>
          <div className="hp-bar-fill" style={{ width: `${Math.round(frac * 100)}%` }} />
        </div>
        <div className="hp-bar-labels">
          <span>{labels.left}</span>
          <span>{labels.right}</span>
        </div>
        {activeCard}
        <ol className="tl">{rows.map(row)}</ol>
        {elseLink}
      </>
    );
  }

  return (
    <div className="home hp">
      {header}
      {state.kind === 'none' && activeCard}
      {body}
      {picker && <TypePicker onPick={pick} onClose={() => setPicker(false)} />}
      {active && sheet && !confirm && (
        <div className="overlay" onClick={closeAll}>
          <div className="sheet" role="dialog" aria-label="Unfinished workout" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Workout in progress</h2>
            <p className="muted small">
              {active.title}, {progress}. Finish it before starting a new one?
            </p>
            <button className="primary" onClick={resume}>
              Resume
            </button>
            <button className="secondary" style={{ marginTop: 8 }} onClick={finish}>
              Finish and save
            </button>
            <button className="secondary danger" style={{ marginTop: 8 }} onClick={() => setConfirm(true)}>
              Discard and start new
            </button>
            <button className="link" style={{ marginTop: 8 }} onClick={closeAll}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {active && confirm && (
        <div className="overlay" onClick={closeAll}>
          <div className="sheet" role="alertdialog" aria-label="Confirm discard" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Discard this workout?</h2>
            <p className="muted small">Nothing from {active.title} will be saved.</p>
            <button className="primary danger-fill" onClick={discard}>
              {pending ? 'Discard and start new' : 'Discard'}
            </button>
            <button className="secondary" style={{ marginTop: 8 }} onClick={closeAll}>
              Keep workout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
