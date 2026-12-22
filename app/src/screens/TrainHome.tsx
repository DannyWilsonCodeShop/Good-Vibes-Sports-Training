import { nextSlot } from '../data/plyometrics';
import { jumpProgress } from '../engine/session';
import type { TrainingType } from '../engine/types';
import { unlockAudio } from '../coach/audio';
import { currentIndex } from '../engine/wizard';
import { fmtDate, fmtDayShort } from '../format';
import type { AppData } from '../store';
import { nextDay } from './StrengthSetup';
import { WeeklyGoalCard } from './WeeklyGoal';

export function TrainHome({ data, onSetup, onResume }: { data: AppData; onSetup: (t: TrainingType) => void; onResume: () => void }) {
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

  const cur = active ? currentIndex(active) : -1;

  return (
    <>
      <img className="logo" src="/logo-dark.png" alt="VYBE Sports" />
      <p className="center muted small" style={{ marginTop: 0 }}>
        {fmtDate(new Date().toISOString())}
      </p>

      {active && (
        <button className="card accent row" onClick={() => { unlockAudio(); onResume(); }}>
          <span>
            <strong>Keep going: {active.title}</strong>
            <div className="muted small">
              {cur >= 0 ? `${active.items[cur].name}` : 'Ready to finish'}
            </div>
          </span>
          <span className="accent-text" style={{ fontWeight: 800 }}>
            Resume ›
          </span>
        </button>
      )}

      {choices.map((c) => {
        const l = last(c.type);
        return (
          <button key={c.type} className="card big-choice" onClick={() => onSetup(c.type)} disabled={!!active}>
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

      <WeeklyGoalCard data={data} />
    </>
  );
}
