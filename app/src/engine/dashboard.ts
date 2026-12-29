/**
 * Home dashboard numbers: last workout, this week, next badge. Pure; every function takes the time it needs.
 * Days and weeks are local; weeks run Monday to Sunday.
 */
import { allWeeklyStats, BADGES, dayStreak, earnedBadges, goalStreak, weekStreak, type BadgeDef } from './awards';
import { distanceIn } from './run';
import type { BodyWeight, JumpHeight, Session, TrainingType } from './types';
import type { Unit } from './weightEngine';
import { weekStart } from './weekly';
import { yogaPosesDone } from './yoga';

export interface LastWorkout {
  session: Session;
  type: TrainingType;
  title: string;
  /** Whole local calendar days between the workout's start date and now (0 = today). */
  daysAgo: number;
  minutes: number;
  sizeLabel: string;
}

export interface WeekSummary {
  workouts: number;
  goal: number;
  minutes: number;
}

export interface NextBadge {
  badge: BadgeDef;
  remaining: number;
  unit: 'day' | 'week' | 'workout';
}

const DAY_MS = 86400_000;
const dayIndex = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
const endMs = (s: Session) => new Date(s.finishedAt ?? s.startedAt).getTime();
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function sizeLabel(s: Session): string {
  if (s.type === 'run') return s.runData ? `${distanceIn(s.runData).toFixed(2)} ${s.runData.unit}` : 'Run';
  if (s.type === 'yoga') return plural(yogaPosesDone(s), 'pose', 'poses');
  if (s.mode === 'openplay') return 'Open play';
  return plural(s.items.filter((it) => !it.dropped).length, 'exercise', 'exercises');
}

/** The latest finished session, or null when there is none. */
export function lastWorkout(sessions: Session[], now: Date): LastWorkout | null {
  let best: Session | undefined;
  for (const s of sessions) {
    if (!s.finishedAt) continue;
    if (!best || endMs(s) > endMs(best)) best = s;
  }
  if (!best) return null;
  const start = new Date(best.startedAt);
  const seconds = best.durationSec ?? (new Date(best.finishedAt!).getTime() - start.getTime()) / 1000;
  return {
    session: best,
    type: best.type,
    title: best.title,
    daysAgo: Math.max(0, dayIndex(now) - dayIndex(start)),
    minutes: Math.max(1, Math.round(seconds / 60)),
    sizeLabel: sizeLabel(best),
  };
}

/** Workouts and minutes of the current Monday-to-Sunday week. */
export function weekSummary(sessions: Session[], goal: number, now: Date): WeekSummary {
  const from = weekStart(now);
  const to = new Date(from);
  to.setDate(to.getDate() + 7);
  const inWeek = sessions.filter((s) => {
    if (!s.finishedAt) return false;
    const t = new Date(s.startedAt);
    return t >= from && t < to;
  });
  const sec = inWeek.reduce((sum, s) => sum + (s.durationSec ?? 0), 0);
  return { workouts: inWeek.length, goal, minutes: Math.round(sec / 60) };
}

/** The unearned workout-count, day-streak, week-streak or weekly-goal badge with the fewest left. */
export function nextBadge(
  sessions: Session[],
  heights: JumpHeight[],
  bodyWeights: BodyWeight[],
  unit: Unit,
  now: Date,
  goal: number,
): NextBadge | null {
  const earned = earnedBadges(sessions, heights, bodyWeights, unit, now, goal);
  const current: Record<string, { value: number; unit: NextBadge['unit'] }> = {
    Workouts: { value: sessions.filter((s) => s.finishedAt && new Date(s.startedAt) <= now).length, unit: 'workout' },
    'Day streak': { value: dayStreak(sessions, now).current, unit: 'day' },
    'Week streak': { value: weekStreak(sessions, now).current, unit: 'week' },
    'Weekly goal': { value: goalStreak(allWeeklyStats(sessions, goal, now)).current, unit: 'week' },
  };
  let best: NextBadge | null = null;
  for (const badge of BADGES) {
    const cur = current[badge.group];
    if (!cur || earned.has(badge.id)) continue;
    const threshold = Number(badge.id.split('-')[1]);
    if (!Number.isFinite(threshold)) continue;
    const remaining = Math.max(1, threshold - cur.value);
    if (!best || remaining < best.remaining) best = { badge, remaining, unit: cur.unit };
  }
  return best;
}

export function agoLabel(daysAgo: number): string {
  if (daysAgo <= 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return `${daysAgo} days ago`;
}

export function toGoLabel(next: Pick<NextBadge, 'remaining' | 'unit'>): string {
  if (next.unit === 'workout') return `${next.remaining} to go`;
  return `${plural(next.remaining, next.unit, `${next.unit}s`)} to go`;
}

export function nextBadgeText(next: NextBadge): string {
  return `Next badge: ${next.badge.title} · ${toGoLabel(next)}`;
}
