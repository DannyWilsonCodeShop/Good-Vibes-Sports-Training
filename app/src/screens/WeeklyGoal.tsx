import { GOAL_CHOICES } from '../engine/weekly';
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

/** Sheet to change the weekly workout goal. Opened from the week card on Home. */
export function WeeklyGoalSheet({ data, onClose }: { data: AppData; onClose: () => void }) {
  const { settings, setSettings } = data;
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Weekly goal" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <h2 style={{ fontSize: '1.3rem' }}>Weekly goal</h2>
        <p className="muted small">Workouts per week. Strength, jump and basketball all count. Weeks run Monday to Sunday.</p>
        <GoalPicker value={settings.weeklyGoal} onPick={(n) => setSettings({ ...settings, weeklyGoal: n })} />
        <button className="primary" style={{ marginTop: 18 }} onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
