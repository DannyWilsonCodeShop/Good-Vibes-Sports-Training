import { nextSlot } from '../data/plyometrics';
import { jumpProgress } from '../engine/session';
import type { TrainingType } from '../engine/types';
import { unlockAudio } from '../coach/audio';
import { isComplete } from '../engine/wizard';
import { playMs } from '../engine/openplay';
import { fmtDate, fmtDayShort, fmtMinutes } from '../format';
import type { AppData } from '../store';
import { nextDay } from './StrengthSetup';
import { WeeklyGoalCard } from './WeeklyGoal';
import { BodyWeightSheet } from './BodyWeightSheet';
import { useState } from 'react';
import { encouragement, greeting } from '../coach/greeting';
import { needsWeighIn } from '../engine/body';
import { streak, weeklyStats } from '../engine/weekly';
import { todayLocal } from '../format';
import { StreakRow, useStreaks } from './Awards';

export function TrainHome({ data, onSetup, onResume, onFinish, onDiscard, onAwards }: { data: AppData; onAwards: () => void; onSetup: (t: TrainingType) => void; onResume: () => void; onFinish: () => void; onDiscard: () => void }) {
  const { sessions, settings, plans, active } = data;
  const last = (t: TrainingType) =>
    sessions.filter((s) => s.type === t && s.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const slot = nextSlot(jumpProgress(sessions, settings.jumpRun));

  const choices: { type: TrainingType; icon: string; name: string; sub: string }[] = [
    { type: 'strength', icon: '🏋️', name: 'Strength', sub: `${nextDay(plans, sessions).name} is next` },
    { type: 'jump', icon: '🚀', name: 'Plyometrics', sub: slot ? `Week ${slot.week}, Day ${slot.dayIndex + 1}` : '15-week program complete' },
    { type: 'hoops', icon: '🏀', name: 'Basketball', sub: 'Camp routine' },
    { type: 'run', icon: '👟', name: 'Run', sub: 'GPS distance, pace and splits' },
  ];

  const streaks = useStreaks(data);
  const [weighOpen, setWeighOpen] = useState(false);
  const stats = weeklyStats(sessions, settings.weeklyGoal, new Date(), 12);
  const hello = greeting(data.firstName, new Date());
  const nudge = encouragement(stats[stats.length - 1], streak(stats));
  const weighIn = needsWeighIn(data.bodyWeights, todayLocal());

  // `pending` is a training type tapped while a workout is active; discarding then starts it.
  const [pending, setPending] = useState<TrainingType | null>(null);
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
    if (t) onSetup(t);
  };

  return (
    <div className="home">
      <img className="logo" src="/logo-dark.png" alt="VYBE Sports" />
      <div className="home-hello">
        <strong className="gold-text">{hello}</strong>
        <div className="gold-text small">{nudge}</div>
        <div className="muted tiny">{fmtDate(new Date().toISOString())}</div>
      </div>
      <StreakRow streaks={streaks} onOpen={onAwards} />

      {weighIn && !active && (
        <div className="card weigh-card row">
          <strong>Weekly weigh-in</strong>
          <button className="secondary" onClick={() => setWeighOpen(true)}>
            Log weight
          </button>
        </div>
      )}

      {active && (
        <div className="card accent active-card" aria-label="Unfinished workout">
          <div className="row">
            <strong>{active.title}</strong>
            <span className="muted small">{progress}</span>
          </div>
          <div className="active-actions">
            <button className="primary" onClick={resume}>
              Resume
            </button>
            <button className="secondary" onClick={finish}>
              Finish and save
            </button>
            <button className="link danger" onClick={() => setConfirm(true)}>
              Discard
            </button>
          </div>
        </div>
      )}

      {choices.map((c) => {
        const l = last(c.type);
        return (
          <button key={c.type} className="card big-choice" onClick={() => (active ? (setPending(c.type), setSheet(true)) : onSetup(c.type))}>
            <span className="icon">{c.icon}</span>
            <span>
              <div className="name">{c.name}</div>
              <div className="muted small">{c.sub}</div>
              {l && <div className="muted tiny">Last: {fmtDayShort(l.startedAt)}</div>}
            </span>
            <span className="chev">›</span>
          </button>
        );
      })}

      {!active && <WeeklyGoalCard data={data} />}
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
