/**
 * Weekly workout goal (e.g. 5 workouts a week). Weeks run Monday to Sunday in local time.
 * Every finished workout counts, whatever the type. Each finished workout records the goal
 * that was set at the time, so changing the goal later does not rewrite past weeks.
 */
import type { Session } from './types';

export const GOAL_CHOICES = [3, 5, 7, 10];

/** Local Monday 00:00 of the week containing `d`. */
export function weekStart(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (out.getDay() + 6) % 7; // Monday = 0
  out.setDate(out.getDate() - day);
  return out;
}

export interface WeekStat {
  /** Monday of the week (local), ISO date YYYY-MM-DD. */
  start: string;
  count: number;
  goal: number;
  met: boolean;
}

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The last `weeks` weeks ending with the current one, oldest first. */
export function weeklyStats(sessions: Session[], currentGoal: number, now: Date, weeks = 12): WeekStat[] {
  const finished = sessions.filter((s) => s.finishedAt);
  const thisWeek = weekStart(now);
  const out: WeekStat[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - i * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const inWeek = finished
      .filter((s) => {
        const t = new Date(s.startedAt);
        return t >= start && t < end;
      })
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    const recorded = inWeek.length ? inWeek[inWeek.length - 1].weeklyGoal : undefined;
    const goal = i === 0 ? currentGoal : (recorded ?? currentGoal);
    out.push({ start: isoDay(start), count: inWeek.length, goal, met: inWeek.length >= goal });
  }
  return out;
}

/** Weeks in a row the goal was met, counting this week only once it is met. */
export function streak(stats: WeekStat[]): number {
  let n = 0;
  for (let i = stats.length - 1; i >= 0; i--) {
    if (stats[i].met) n++;
    else if (i === stats.length - 1) continue; // this week is still in progress
    else break;
  }
  return n; // same rule as goalStreak().current in awards.ts
}
