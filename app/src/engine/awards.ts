/**
 * Streaks and badges, computed from saved history on every render. Nothing is stored, so a badge
 * can never be lost: the walk over history only adds. Days and weeks are local; weeks run Monday to Sunday.
 */
import type { BodyWeight, JumpHeight, Session } from './types';
import type { Unit } from './weightEngine';
import { FULL_FLOW } from '../data/yoga';
import { flowSeconds } from './yoga';
/** Flow position reached: time spent plus the time jumped over by skipping. */
const flowPositionSec = (s: { durationSec?: number; yoga?: { skippedMs: number } }) => (s.durationSec ?? 0) + (s.yoga?.skippedMs ?? 0) / 1000;
import { weekStart, weeklyStats, type WeekStat } from './weekly';

export interface Streak {
  current: number;
  best: number;
}

const DAY_MS = 86400_000;

/** Whole-day index of a local calendar date. */
function dayIndex(d: Date): number {
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}
/** Week index (Monday-based) of a local date. */
function weekIndex(d: Date): number {
  return Math.round(dayIndex(weekStart(d)) / 7);
}
function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function finishedSorted(sessions: Session[]): Session[] {
  return sessions.filter((s) => s.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

/** Streak over a set of period indexes. `cur` is the index of the current period. */
function periodStreak(indexes: Iterable<number>, cur: number): Streak {
  const set = new Set(indexes);
  const sorted = [...set].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = NaN;
  for (const i of sorted) {
    run = i === prev + 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = i;
  }
  let i = set.has(cur) ? cur : cur - 1;
  let current = 0;
  while (set.has(i)) {
    current++;
    i--;
  }
  return { current, best: Math.max(best, current) };
}

/** Local calendar days in a row with a finished workout. Today counts once a workout is finished today. */
export function dayStreak(sessions: Session[], now: Date): Streak {
  return periodStreak(finishedSorted(sessions).map((s) => dayIndex(new Date(s.startedAt))), dayIndex(now));
}

/** Monday-to-Sunday weeks in a row with a finished workout. */
export function weekStreak(sessions: Session[], now: Date): Streak {
  return periodStreak(finishedSorted(sessions).map((s) => weekIndex(new Date(s.startedAt))), weekIndex(now));
}

/** Weeks in a row the goal was met. The last entry is the current week and counts only once met. */
export function goalStreak(stats: WeekStat[]): Streak {
  let best = 0;
  let run = 0;
  for (const w of stats) {
    run = w.met ? run + 1 : 0;
    if (run > best) best = run;
  }
  let current = 0;
  for (let i = stats.length - 1; i >= 0; i--) {
    if (stats[i].met) current++;
    else if (i === stats.length - 1) continue;
    else break;
  }
  return { current, best: Math.max(best, current) };
}

/** Weekly stats from the week of the first finished workout to the current week (not capped at 12 weeks). */
export function allWeeklyStats(sessions: Session[], currentGoal: number, now: Date): WeekStat[] {
  const first = finishedSorted(sessions)[0];
  if (!first) return weeklyStats(sessions, currentGoal, now, 1);
  const span = weekIndex(now) - weekIndex(new Date(first.startedAt)) + 1;
  return weeklyStats(sessions, currentGoal, now, Math.max(1, span));
}

export interface BadgeDef {
  id: string;
  group: string;
  title: string;
  /** What to do to earn it, e.g. "Finish 25 workouts". */
  need: string;
}

const b = (id: string, group: string, title: string, need: string): BadgeDef => ({ id, group, title, need });

export const BADGES: BadgeDef[] = [
  b('workouts-1', 'Workouts', 'First workout', 'Finish your first workout'),
  b('workouts-10', 'Workouts', '10 workouts', 'Finish 10 workouts'),
  b('workouts-25', 'Workouts', '25 workouts', 'Finish 25 workouts'),
  b('workouts-50', 'Workouts', '50 workouts', 'Finish 50 workouts'),
  b('workouts-100', 'Workouts', '100 workouts', 'Finish 100 workouts'),
  b('workouts-250', 'Workouts', '250 workouts', 'Finish 250 workouts'),
  b('type-strength', 'Training types', 'First strength', 'Finish a strength workout'),
  b('type-jump', 'Training types', 'First plyometrics', 'Finish a plyometrics workout'),
  b('type-hoops', 'Training types', 'First basketball', 'Finish a basketball workout'),
  b('type-run', 'Training types', 'First run', 'Finish a run'),
  b('type-calisthenics', 'Training types', 'First calisthenics', 'Finish a calisthenics workout'),
  b('type-yoga', 'Training types', 'First yoga', 'Finish a yoga flow'),
  b('type-all', 'Training types', 'All four types', 'Finish one of each of the four types'),
  b('type-five', 'Training types', 'All five types', 'Finish one of each of the five types'),
  b('type-six', 'Training types', 'All six types', 'Finish one of each of the six types'),
  b('yoga-full', 'Yoga', 'Full flow', 'Finish the full yoga flow once'),
  b('days-3', 'Day streak', '3 days', 'Work out 3 days in a row'),
  b('days-7', 'Day streak', '7 days', 'Work out 7 days in a row'),
  b('days-14', 'Day streak', '14 days', 'Work out 14 days in a row'),
  b('days-30', 'Day streak', '30 days', 'Work out 30 days in a row'),
  b('weeks-4', 'Week streak', '4 weeks', 'Work out 4 weeks in a row'),
  b('weeks-12', 'Week streak', '12 weeks', 'Work out 12 weeks in a row'),
  b('weeks-26', 'Week streak', '26 weeks', 'Work out 26 weeks in a row'),
  b('weeks-52', 'Week streak', '52 weeks', 'Work out 52 weeks in a row'),
  b('goal-1', 'Weekly goal', 'Goal met', 'Meet your weekly goal once'),
  b('goal-4', 'Weekly goal', '4 goals in a row', 'Meet your weekly goal 4 weeks in a row'),
  b('goal-12', 'Weekly goal', '12 goals in a row', 'Meet your weekly goal 12 weeks in a row'),
  b('strength-baseline', 'Strength', 'Baseline set', 'Finish your first strength workout'),
  b('strength-lvl-1', 'Strength', 'First level-up', 'Level up an exercise'),
  b('strength-lvl-10', 'Strength', '10 level-ups', 'Level up 10 times'),
  b('strength-lvl-50', 'Strength', '50 level-ups', 'Level up 50 times'),
  b('hoops-5', 'Basketball', '5 open plays', 'Finish 5 open play sessions'),
  b('hoops-10h', 'Basketball', '10 hours of open play', 'Play 10 hours of open play'),
  b('run-10', 'Running', '10 miles', 'Run 10 miles in total (16 km)'),
  b('run-50', 'Running', '50 miles', 'Run 50 miles in total (80 km)'),
  b('weigh-4', 'Body weight', '4 weigh-ins', 'Weigh in 4 weeks in a row'),
  b('time-early', 'Time of day', 'Early bird', 'Start a workout before 7 am'),
  b('time-night', 'Time of day', 'Night owl', 'Start a workout at 9 pm or later'),
  b('comeback', 'Comeback', 'Comeback', 'Work out after 14 or more days off'),
];

const M_PER_MILE = 1609.344;

/**
 * Every badge earned so far, with the date (YYYY-MM-DD, local) of the workout or entry that first met it.
 * `goal` is the current weekly goal, used for weeks where no workout recorded one.
 * `heights` is accepted for symmetry with the stored history; no badge uses it.
 */
export function earnedBadges(
  sessions: Session[],
  _heights: JumpHeight[],
  bodyWeights: BodyWeight[],
  unit: Unit,
  now: Date,
  goal = 5,
): Map<string, string> {
  const out = new Map<string, string>();
  const stamp = (id: string, date: string) => {
    if (!out.has(id)) out.set(id, date);
  };
  const finished = finishedSorted(sessions).filter((s) => new Date(s.startedAt) <= now);

  let count = 0;
  const types = new Set<string>();
  const days = new Set<number>();
  const weeks = new Set<number>();
  const weekInfo = new Map<number, { count: number; goal?: number }>();
  let levelUps = 0;
  let hoopsOpen = 0;
  let openSec = 0;
  let runM = 0;
  let prevStart: number | undefined;
  const runLimit = unit === 'kg' ? { a: 16000, b: 80000 } : { a: 10 * M_PER_MILE, b: 50 * M_PER_MILE };

  const backRun = (has: (i: number) => boolean, from: number) => {
    let n = 0;
    for (let i = from; has(i); i--) n++;
    return n;
  };

  for (const s of finished) {
    const start = new Date(s.startedAt);
    const date = isoDay(start);
    count++;
    for (const [n, id] of [[1, 'workouts-1'], [10, 'workouts-10'], [25, 'workouts-25'], [50, 'workouts-50'], [100, 'workouts-100'], [250, 'workouts-250']] as const) {
      if (count >= n) stamp(id, date);
    }

    const type = s.type as string;
    const typeId: Record<string, string> = { strength: 'type-strength', jump: 'type-jump', hoops: 'type-hoops', run: 'type-run', calisthenics: 'type-calisthenics', yoga: 'type-yoga' };
    if (typeId[type] && !(type === 'yoga' && s.items.length > 0 && !s.items.some((it) => it.sets.length > 0))) {
      types.add(type);
      stamp(typeId[type], date);
    }
    if (['strength', 'jump', 'hoops', 'run'].every((t) => types.has(t))) stamp('type-all', date);
    if (['strength', 'jump', 'hoops', 'run', 'calisthenics'].every((t) => types.has(t))) stamp('type-five', date);
    if (Object.keys(typeId).every((t) => types.has(t))) stamp('type-six', date);
    if (type === 'yoga' && s.yoga?.kind === 'full' && flowPositionSec(s) >= 0.8 * flowSeconds(FULL_FLOW) && (s.yoga.skipped?.length ?? 0) <= 0.2 * FULL_FLOW.length) stamp('yoga-full', date);

    const di = dayIndex(start);
    const wi = weekIndex(start);
    days.add(di);
    weeks.add(wi);
    const dRun = backRun((i) => days.has(i), di);
    for (const n of [3, 7, 14, 30]) if (dRun >= n) stamp(`days-${n}`, date);
    const wRun = backRun((i) => weeks.has(i), wi);
    for (const n of [4, 12, 26, 52]) if (wRun >= n) stamp(`weeks-${n}`, date);

    const info = weekInfo.get(wi) ?? { count: 0 };
    info.count++;
    if (s.weeklyGoal !== undefined) info.goal = s.weeklyGoal;
    weekInfo.set(wi, info);
    const met = (i: number) => {
      const w = weekInfo.get(i);
      return !!w && w.count >= (w.goal ?? goal);
    };
    const gRun = backRun(met, wi);
    if (gRun >= 1) stamp('goal-1', date);
    if (gRun >= 4) stamp('goal-4', date);
    if (gRun >= 12) stamp('goal-12', date);

    if (type === 'strength') {
      stamp('strength-baseline', date);
      levelUps += s.items.filter((it) => it.levelUp).length;
      if (levelUps >= 1) stamp('strength-lvl-1', date);
      if (levelUps >= 10) stamp('strength-lvl-10', date);
      if (levelUps >= 50) stamp('strength-lvl-50', date);
    }

    if (s.mode === 'openplay') {
      hoopsOpen++;
      openSec += s.durationSec ?? 0;
      if (hoopsOpen >= 5) stamp('hoops-5', date);
      if (openSec >= 10 * 3600) stamp('hoops-10h', date);
    }

    if (type === 'run') {
      runM += s.runData?.distanceM ?? 0;
      if (runM >= runLimit.a) stamp('run-10', date);
      if (runM >= runLimit.b) stamp('run-50', date);
    }

    const hour = start.getHours();
    if (hour < 7) stamp('time-early', date);
    if (hour >= 21) stamp('time-night', date);

    if (prevStart !== undefined && start.getTime() - prevStart >= 14 * DAY_MS) stamp('comeback', date);
    prevStart = start.getTime();
  }

  const weighWeeks = new Set<number>();
  for (const e of [...bodyWeights].sort((x, y) => x.date.localeCompare(y.date))) {
    if (new Date(`${e.date}T12:00:00`) > now) continue;
    const wi = weekIndex(new Date(`${e.date}T12:00:00`));
    weighWeeks.add(wi);
    if (backRun((i) => weighWeeks.has(i), wi) >= 4) stamp('weigh-4', e.date);
  }

  return out;
}

/** Badge ids in `after` that are not in `before`. */
export function newBadges(before: Map<string, string>, after: Map<string, string>): string[] {
  return [...after.keys()].filter((id) => !before.has(id));
}
