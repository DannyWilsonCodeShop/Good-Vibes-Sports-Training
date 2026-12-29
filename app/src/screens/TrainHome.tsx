import { nextSlot } from '../data/plyometrics';
import { jumpProgress } from '../engine/session';
import type { TrainingType } from '../engine/types';
import { unlockAudio } from '../coach/audio';
import { isComplete } from '../engine/wizard';
import { playMs } from '../engine/openplay';
import { fmtMinutes } from '../format';
import type { AppData } from '../store';
import { nextDay } from './StrengthSetup';
import { WeeklyGoalSheet } from './WeeklyGoal';
import { BodyWeightSheet } from './BodyWeightSheet';
import { useState } from 'react';
import { greeting } from '../coach/greeting';
import { nextConditioning } from '../engine/calisthenics';
import { TypeWheel } from '../components/TypeWheel';
import { HomeDashboard } from '../components/HomeDashboard';
import { TrophyIcon } from '../components/Icons';
const WHEEL_ORDER: { type: TrainingType; name: string }[] = [
  { type: 'strength', name: 'Strength' },
  { type: 'jump', name: 'Plyometrics' },
  { type: 'calisthenics', name: 'Calisthenics' },
  { type: 'yoga', name: 'Yoga' },
  { type: 'hoops', name: 'Basketball' },
  { type: 'run', name: 'Run' },
];
export function TrainHome({ data, onSetup, onResume, onFinish, onDiscard, onAwards }: { data: AppData; onAwards: () => void; onSetup: (t: TrainingType, dayName?: string) => void; onResume: () => void; onFinish: () => void; onDiscard: () => void }) {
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
  const [weighOpen, setWeighOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const hello = greeting(data.firstName, now);
  // `pending` is a training type (and, for Strength, a plan day name) tapped while a workout is active; discarding then starts it.
  const [pending, setPending] = useState<{ type: TrainingType; day?: string } | null>(null);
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
    if (t) onSetup(t.type, t.day);
  };
  const pick = (t: TrainingType, day?: string) => {
    if (active) {
      setPending({ type: t, day });
      setSheet(true);
    } else {
      onSetup(t, day);
    }
  };
  return (
    <div className="home">
      <div className="home-head">
        <span className="logo-chip">
          <img className="logo" src="/logo-dark.png" alt="VYBE Sports" />
        </span>
        <button className="home-trophy" aria-label="Awards" onClick={onAwards}>
          <TrophyIcon size={26} />
        </button>
      </div>
      <div className="home-hello gold-text">{hello}</div>
      <TypeWheel items={wheelItems} onOpen={(t) => pick(t)} />
      <HomeDashboard
        data={data}
        active={active ? { title: active.title, progress, onResume: resume, onFinish: finish, onDiscard: () => setConfirm(true) } : null}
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
