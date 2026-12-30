import { nextSlot } from '../data/plyometrics';
import { jumpProgress } from '../engine/session';
import type { TrainingType } from '../engine/types';
import { unlockAudio } from '../coach/audio';
import { isComplete } from '../engine/wizard';
import { playMs } from '../engine/openplay';
import { fmtDayShort, fmtMinutes, todayLocal } from '../format';
import type { AppData } from '../store';
import { nextDay } from './StrengthSetup';
import { WeeklyGoalSheet } from './WeeklyGoal';
import { BodyWeightSheet } from './BodyWeightSheet';
import { useMemo, useState } from 'react';
import { greeting } from '../coach/greeting';
import { nextConditioning } from '../engine/calisthenics';
import { startWheelOnce, TypeWheel } from '../components/TypeWheel';
import { HomeDashboard, type PlanSlot } from '../components/HomeDashboard';
import type { TestKind } from '../engine/coach/fitnessTest';
import { itemName, TEST_KIND_LABEL } from '../engine/coach/myProgram';
import { dayPlan, upcomingLine, wheelIndexFor } from '../engine/coach/today';
import type { CheckInRecord, PlannedWorkout } from '../engine/coach/types';
import { workoutLine } from './Today';
import { TrophyIcon } from '../components/Icons';
const WHEEL_ORDER: { type: TrainingType; name: string }[] = [
  { type: 'strength', name: 'Strength' },
  { type: 'jump', name: 'Plyometrics' },
  { type: 'calisthenics', name: 'Calisthenics' },
  { type: 'yoga', name: 'Yoga' },
  { type: 'hoops', name: 'Basketball' },
  { type: 'run', name: 'Run' },
];
export function TrainHome({ data, onSetup, onResume, onFinish, onDiscard, onAwards, onCoach, onMyProgram, notes, onDismissNotes, onPlanTest, onPlanCheckIn, onStartPlanned }: { data: AppData; onStartPlanned?: (item: PlannedWorkout) => void; notes?: string[]; onDismissNotes?: () => void; onPlanTest?: (kind: TestKind) => void; onPlanCheckIn?: (weekStart: string, kind: CheckInRecord['kind']) => void; onAwards: () => void; onCoach?: () => void; onMyProgram?: () => void; onSetup: (t: TrainingType, dayName?: string) => void; onResume: () => void; onFinish: () => void; onDiscard: () => void }) {
  const { sessions, settings, plans, active } = data;
  const now = new Date();
  const slot = nextSlot(jumpProgress(sessions, settings.jumpRun));
  const status: Record<TrainingType, string> = {
    strength: `${nextDay(plans, sessions).name} next`,
    jump: slot ? `Week ${slot.week}, Day ${slot.dayIndex + 1}` : '15-week program complete',
    calisthenics: `Conditioning ${nextConditioning(sessions).slice(2)} next`,
    yoga: 'Full or short flow',
    hoops: 'Drills or open play',
    run: 'GPS distance and pace',
  };
  const wheelItems = WHEEL_ORDER.map((w) => ({ ...w, status: status[w.type] }));
  // The Program's plan for today (Requirement 5.6): the wheel starts on today's type, once per day.
  const today = todayLocal();
  const dp = useMemo(
    () => dayPlan(data.program, data.programWeeks, sessions, data.fitnessTests, data.checkIns, today, data.coachProfile),
    [data.program, data.programWeeks, sessions, data.fitnessTests, data.checkIns, today, data.coachProfile],
  );
  if (dp?.workout?.type) startWheelOnce(wheelIndexFor(dp.workout.type, WHEEL_ORDER.map((w) => w.type)), today);
  const [weighOpen, setWeighOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const hello = greeting(data.firstName, now);
  // `pending` is a training type (and, for Strength, a plan day name) tapped while a workout is active; discarding then starts it.
  const [pending, setPending] = useState<{ type: TrainingType; day?: string; item?: PlannedWorkout } | null>(null);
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
    if (t?.item) onStartPlanned?.(t.item);
    else if (t) onSetup(t.type, t.day);
  };
  const pick = (t: TrainingType, day?: string) => {
    if (active) {
      setPending({ type: t, day });
      setSheet(true);
    } else {
      onSetup(t, day);
    }
  };
  // The plan card's Start: the planned session starts directly (Requirement 14).
  const pickPlanned = (item: PlannedWorkout) => {
    if (!item.type) return;
    if (active) {
      setPending({ type: item.type, item });
      setSheet(true);
    } else if (onStartPlanned) onStartPlanned(item);
    else onSetup(item.type);
  };
  let notice: PlanSlot['notice'] = null;
  if (dp?.test && onPlanTest) {
    const t = dp.test;
    notice = { text: `${TEST_KIND_LABEL[t.kind]} due`, action: { label: 'Start', run: () => onPlanTest(t.kind) } };
  } else if (dp?.checkIn && onPlanCheckIn) {
    const c = dp.checkIn;
    notice = { text: 'Weekly check-in due', action: { label: 'Start', run: () => onPlanCheckIn(c.weekStart, c.kind) } };
  } else if (notes && notes.length) {
    notice = { text: notes.slice(0, 2).join(' '), dismiss: onDismissNotes };
  }
  const planSlot: PlanSlot | null = dp
    ? {
        card: dp.workout?.type ? { type: dp.workout.type, name: itemName(dp.workout), line: workoutLine(data, dp.workout, dp.cali), item: dp.workout } : null,
        tomorrow: dp.workout ? null : upcomingLine(dp.upcoming, today, fmtDayShort),
        onStart: pickPlanned,
        notice,
      }
    : null;
  return (
    <div className="home">
      <div className="home-head">
        <span className="logo-chip">
          <img className="logo" src="/logo-dark.png" alt="VYBE Sports" />
        </span>
        <span className="home-head-actions">
          {data.program && onMyProgram && (
            <button className="home-chip" onClick={onMyProgram}>
              My Program
            </button>
          )}
          <button className="home-trophy" aria-label="Awards" onClick={onAwards}>
            <TrophyIcon size={26} />
          </button>
        </span>
      </div>
      <div className="home-hello gold-text">{hello}</div>
      <TypeWheel items={wheelItems} onOpen={(t) => pick(t)} />
      <HomeDashboard
        data={data}
        active={active ? { title: active.title, progress, onResume: resume, onFinish: finish, onDiscard: () => setConfirm(true) } : null}
        onCoach={onCoach}
        plan={planSlot}
        onStartAgain={(last) => pick(last.type, last.type === 'strength' ? last.title : undefined)}
        onOpenGoal={() => setGoalOpen(true)}
        onWeigh={() => setWeighOpen(true)}
      />
      {goalOpen && <WeeklyGoalSheet data={data} onClose={() => setGoalOpen(false)} />}
      {weighOpen && <BodyWeightSheet data={data} onClose={() => setWeighOpen(false)} />}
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
