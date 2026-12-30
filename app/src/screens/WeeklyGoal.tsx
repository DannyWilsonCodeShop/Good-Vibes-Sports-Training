import { GOAL_CHOICES } from '../engine/weekly';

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
