import { nextSlot } from '../data/plyometrics';
import { jumpProgress } from '../engine/session';
import type { TrainingType } from '../engine/types';
import { unlockAudio } from '../coach/audio';
import { isComplete } from '../engine/wizard';
import { playMs } from '../engine/openplay';
import { fmtMinutes, todayLocal } from '../format';
import type { AppData } from '../store';
import { nextDay } from './StrengthSetup';
import { WeeklyGoalSheet } from './WeeklyGoal';
import { BodyWeightSheet } from './BodyWeightSheet';
import { useState } from 'react';
import { greeting } from '../coach/greeting';
import { needsWeighIn } from '../engine/body';
import { weeklyStats } from '../engine/weekly';
import { dayStreak, weekStreak } from '../engine/awards';
import { upNext, weekDays } from '../engine/upnext';
import { FlameIcon, TRAINING_ICON, TrophyIcon } from '../components/Icons';

const ORDER: TrainingType[] = ['strength', 'jump', 'hoops', 'run', 'calisthenics'];
const TILE_NAME: Record<TrainingType, string> = { strength: 'Strength', jump: 'Plyometrics', hoops: 'Basketball', run: 'Run', calisthenics: 'Calisthenics' };
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function TrainHome({ data, onSetup, onResume, onFinish, onDiscard, onAwards }: { data: AppData; onAwards: () => void; onSetup: (t: TrainingType) => void; onResume: () => void; onFinish: () => void; onDiscard: () => void }) {
  const { sessions, settings, plans, active } = data;
  const now = new Date();
  const slot = nextSlot(jumpProgress(sessions, settings.jumpRun));
  const upType = upNext(sessions, now);
  const upInfo: Record<TrainingType, { name: string; sub: string }> = {
    strength: { name: nextDay(plans, sessions).name, sub: 'Strength' },
    jump: { name: 'Plyometrics', sub: slot ? `Week ${slot.week}, Day ${slot.dayIndex + 1}` : '15-week program complete' },
    hoops: { name: 'Basketball', sub: 'Drills or open play' },
    run: { name: 'Run', sub: 'GPS distance and pace' },
    calisthenics: { name: 'Calisthenics', sub: 'Bodyweight and mobility' },
  };
  const [weighOpen, setWeighOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const stats = weeklyStats(sessions, settings.weeklyGoal, now, 12);
  const week = stats[stats.length - 1];
  const days = dayStreak(sessions, now).current;
  const weeks = weekStreak(sessions, now).current;
  const streakText = days > 0 ? `${days}-day streak` : weeks > 0 ? `${weeks}-week streak` : '';
  const flags = weekDays(sessions, now);
  const todayIdx = (now.getDay() + 6) % 7;
  const hello = greeting(data.firstName, now);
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
  const pick = (t: TrainingType) => {
    if (active) {
      setPending(t);
      setSheet(true);
    } else {
      onSetup(t);
    }
  };
  const UpIcon = TRAINING_ICON[upType];
  return (
    <div className="home">
      <div className="home-head">
        <img className="logo" src="/logo-dark.png" alt="VYBE Sports" />
        <button className="home-trophy" aria-label="Awards" onClick={onAwards}>
          <TrophyIcon size={26} />
        </button>
      </div>
      <div className="home-hello gold-text">{hello}</div>
      {active ? (
        <div className="card accent up-card active-card" aria-label="Unfinished workout">
          <div className="up-text">
            <div className="caps accent-text">In progress</div>
            <div className="up-name">{active.title}</div>
            <div className="muted small">{progress}</div>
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
      ) : (
        <div className="card accent up-card" aria-label="Up next">
          <div className="up-top">
            <div className="up-text">
              <div className="caps accent-text">Up next</div>
              <div className="up-name">{upInfo[upType].name}</div>
              <div className="muted small">{upInfo[upType].sub}</div>
            </div>
            <span className="up-icon">
              <UpIcon size={80} strokeWidth={1.2} />
            </span>
          </div>
          <button className="primary up-start" onClick={() => pick(upType)}>
            Start
          </button>
        </div>
      )}
      <div className="caps train-label">Or train</div>
      <div className="train-tiles">
        {ORDER.filter((t) => t !== upType).map((t) => {
          const I = TRAINING_ICON[t];
          return (
            <button key={t} className="card train-tile" onClick={() => pick(t)}>
              <I size={46} strokeWidth={1.4} />
              <span>{TILE_NAME[t]}</span>
            </button>
          );
        })}
      </div>
      <div className="card week-card">
        <div className="row">
          <button className="week-title" onClick={() => setGoalOpen(true)} aria-label="Change weekly goal">
            This week · {week.count} of {week.goal}
          </button>
          {streakText && (
            <span className="week-streak">
              <FlameIcon size={16} />
              {streakText}
            </span>
          )}
        </div>
        <div className="week-strip">
          {flags.map((on, i) => (
            <div key={i} className="week-day">
              <span className={`wd-dot ${on ? 'on' : i === todayIdx ? 'today' : ''}`} />
              <span className="tiny muted">{DAY_LETTERS[i]}</span>
            </div>
          ))}
        </div>
        {weighIn && !active && (
          <div className="weigh-row row">
            <span className="small">Weekly weigh-in</span>
            <button className="secondary" onClick={() => setWeighOpen(true)}>
              Log weight
            </button>
          </div>
        )}
      </div>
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
