import { useMemo } from 'react';
import { allWeeklyStats, BADGES, dayStreak, earnedBadges, goalStreak, weekStreak, type Streak } from '../engine/awards';
import { fmtDate } from '../format';
import type { AppData } from '../store';

export interface Streaks {
  days: Streak;
  weeks: Streak;
  goals: Streak;
}

export function useStreaks(data: AppData): Streaks {
  const { sessions, settings } = data;
  return useMemo(() => {
    const now = new Date();
    return {
      days: dayStreak(sessions, now),
      weeks: weekStreak(sessions, now),
      goals: goalStreak(allWeeklyStats(sessions, settings.weeklyGoal, now)),
    };
  }, [sessions, settings.weeklyGoal]);
}

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

const STREAK_UNITS: { key: keyof Streaks; unit: string; title: string }[] = [
  { key: 'days', unit: 'day', title: 'Day streak' },
  { key: 'weeks', unit: 'week', title: 'Week streak' },
  { key: 'goals', unit: 'goal', title: 'Goal streak' },
];

/** Compact row of three streak chips; tapping it opens the Awards screen. */
export function StreakRow({ streaks, onOpen }: { streaks: Streaks; onOpen: () => void }) {
  return (
    <button className="streak-row" aria-label="Streaks and badges" onClick={onOpen}>
      {STREAK_UNITS.map((u) => {
        const n = streaks[u.key].current;
        return (
          <span key={u.key} className={`streak-chip${n > 0 ? '' : ' zero'}`}>
            {plural(n, u.unit)}
          </span>
        );
      })}
    </button>
  );
}

export function Awards({ data, onBack }: { data: AppData; onBack: () => void }) {
  const { sessions, heights, bodyWeights, settings } = data;
  const streaks = useStreaks(data);
  const earned = useMemo(
    () => earnedBadges(sessions, heights, bodyWeights, settings.unit, new Date(), settings.weeklyGoal),
    [sessions, heights, bodyWeights, settings.unit, settings.weeklyGoal],
  );
  const groups = useMemo(() => {
    const out: { name: string; items: typeof BADGES }[] = [];
    for (const b of BADGES) {
      let g = out.find((x) => x.name === b.group);
      if (!g) out.push((g = { name: b.group, items: [] }));
      g.items.push(b);
    }
    return out;
  }, []);
  const count = BADGES.filter((b) => earned.has(b.id)).length;

  return (
    <div className="awards">
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Awards</h1>
      <div className="awards-streaks">
        {STREAK_UNITS.map((u) => (
          <div key={u.key} className={`card awards-streak${streaks[u.key].current > 0 ? '' : ' zero'}`}>
            <div className="caps">{u.title}</div>
            <div className="awards-streak-n">{streaks[u.key].current}</div>
            <div className="muted tiny">Best {streaks[u.key].best}</div>
          </div>
        ))}
      </div>
      <div className="caps awards-count">
        {count} of {BADGES.length} earned
      </div>
      <div className="awards-list">
        {groups.map((g) => (
          <section key={g.name}>
            <div className="caps awards-group">{g.name}</div>
            {g.items.map((b) => {
              const date = earned.get(b.id);
              return (
                <div key={b.id} className={`award${date ? ' earned' : ''}`}>
                  <div>
                    <strong>{b.title}</strong>
                    <div className="tiny">{date ? `Earned ${fmtDate(`${date}T12:00:00`)}` : b.need}</div>
                  </div>
                  <span aria-hidden="true">{date ? '★' : '🔒'}</span>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}
