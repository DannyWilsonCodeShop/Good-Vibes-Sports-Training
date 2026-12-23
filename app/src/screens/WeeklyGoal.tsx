import { useState } from 'react';
import { GOAL_CHOICES, streak, weeklyStats } from '../engine/weekly';
import type { AppData } from '../store';

export function GoalPicker({ value, onPick }: { value: number; onPick: (n: number) => void }) {
  const custom = !GOAL_CHOICES.includes(value);
  return (
    <>
      <div className="segmented">
        {GOAL_CHOICES.map((n) => (
          <button key={n} className={value === n ? 'active' : ''} onClick={() => onPick(n)}>
            <strong>{n}</strong>
            <span>a week</span>
          </button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <span className="muted small">Custom</span>
        <span className="row" style={{ gap: 14 }}>
          <button className="secondary" style={{ width: 48, padding: 10 }} onClick={() => onPick(Math.max(1, value - 1))} aria-label="Fewer">
            −
          </button>
          <strong className={custom ? 'accent-text' : ''} style={{ minWidth: 28, textAlign: 'center', fontSize: '1.3rem' }}>
            {value}
          </strong>
          <button className="secondary" style={{ width: 48, padding: 10 }} onClick={() => onPick(Math.min(21, value + 1))} aria-label="More">
            +
          </button>
        </span>
      </div>
    </>
  );
}

/** "This week: 3 of 5" with a dot per workout. Tap to change the goal. */
export function WeeklyGoalCard({ data }: { data: AppData }) {
  const { settings, setSettings, sessions } = data;
  const [open, setOpen] = useState(false);
  const stats = weeklyStats(sessions, settings.weeklyGoal, new Date(), 12);
  const week = stats[stats.length - 1];
  const s = streak(stats);
  const left = Math.max(0, week.goal - week.count);

  return (
    <>
      <button className="card" onClick={() => setOpen(true)}>
        <div className="row">
          <strong>
            This week: {week.count} of {week.goal} workouts
          </strong>
          <span className="link small">Goal</span>
        </div>
        <div className={`week-dots ${left === 0 ? 'met' : ''}`}>
          {Array.from({ length: Math.max(week.goal, week.count) }, (_, i) => (
            <span key={i} className={i < week.count ? 'on' : ''}>
              {i < week.count ? '✓' : ''}
            </span>
          ))}
        </div>
        <div className={`small ${left === 0 ? 'gold-text' : 'muted'}`} style={{ marginTop: 8 }}>
          {left === 0 ? 'Goal met this week. ' : `${left} to go this week. `}
          {s > 0 ? `${s} week${s === 1 ? '' : 's'} in a row.` : ''}
        </div>
      </button>
      {open && (
        <div className="overlay" onClick={() => setOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Weekly goal</h2>
            <p className="muted small">Workouts per week. Strength, jump and basketball all count. Weeks run Monday to Sunday.</p>
            <GoalPicker value={settings.weeklyGoal} onPick={(n) => setSettings({ ...settings, weeklyGoal: n })} />
            <button className="primary" style={{ marginTop: 18 }} onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
