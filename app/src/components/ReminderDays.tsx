import { timeLabel, type WorkoutReminderSettings } from '../engine/workoutReminders';
import type { Weekday } from '../engine/coach/types';

const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "Different time on some days": one compact time row per training day. */
export function ReminderDays({ value, days, onChange }: { value: WorkoutReminderSettings; days: Weekday[]; onChange: (next: WorkoutReminderSettings) => void }) {
  function set(d: Weekday, t: string) {
    const perDay = { ...(value.perDay ?? {}) };
    if (!t || t === value.time) delete perDay[d];
    else perDay[d] = t;
    onChange({ ...value, perDay: Object.keys(perDay).length ? perDay : undefined });
  }
  return (
    <div className="rm-days" role="group" aria-label="Time for each day">
      {days
        .slice()
        .sort((a, b) => a - b)
        .map((d) => (
          <label key={d} className="rm-day">
            <span>{DAY[d]}</span>
            <input type="time" aria-label={`${DAY[d]} reminder time (${timeLabel(value.perDay?.[d] ?? value.time)})`} value={value.perDay?.[d] ?? value.time} onChange={(e) => set(d, e.target.value)} />
          </label>
        ))}
    </div>
  );
}
