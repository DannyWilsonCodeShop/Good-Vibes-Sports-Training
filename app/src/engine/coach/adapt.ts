/**
 * Adapting the plan to what really happened (Requirements 5 and 6). Pure and deterministic: no clock, no randomness.
 * Dates are YYYY-MM-DD strings in local time. Nothing here mutates its arguments.
 */
import type { Session } from '../types';
import { addDays } from './program';
import { canMove, violations } from './rules';
import type {
  CheckInRecord,
  CoachProfile,
  FitnessTestRecord,
  PlannedWorkout,
  PlanType,
  Program,
  ProgramWeek,
  Weekday,
} from './types';

// ---------------------------------------------------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------------------------------------------------

function parts(s: string): [number, number, number] {
  const [y, m, d] = s.split('-').map(Number);
  return [y, m || 1, d || 1];
}

/** The date (YYYY-MM-DD) of a weekday in the week that starts on `weekStart`. */
export function dateOf(weekStart: string, day: number): string {
  return addDays(weekStart, day);
}

/** Whole days from `weekStart` to `date` (0 = the first day; negative before; 7+ after the week). */
export function dayIndex(weekStart: string, date: string): number {
  const [y1, m1, d1] = parts(weekStart);
  const [y2, m2, d2] = parts(date);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** The week that contains the date, if any. */
export function weekFor(weeks: ProgramWeek[], date: string): ProgramWeek | undefined {
  return weeks.find((w) => {
    const i = dayIndex(w.weekStart, date);
    return i >= 0 && i <= 6;
  });
}

export function localDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Local date a finished session counts for; undefined when it is not finished. */
function sessionDate(s: Session): string | undefined {
  return s.finishedAt ? localDate(s.finishedAt) : undefined;
}

function sessionType(s: Session): PlanType {
  if (s.mode === 'openplay') return 'hoops';
  if (s.mode === 'yoga') return 'yoga';
  return s.type;
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TYPE_NAMES: Record<PlanType, string> = {
  strength: 'Strength',
  jump: 'Plyometrics',
  hoops: 'Basketball',
  run: 'Run',
  calisthenics: 'Calisthenics',
  yoga: 'Yoga',
};
function label(it: PlannedWorkout): string {
  if (it.kind === 'test') return 'Physical Fitness Test';
  if (it.kind === 'checkin') return 'Check-in';
  return it.type ? TYPE_NAMES[it.type] : 'Workout';
}

function withItems(week: ProgramWeek, items: PlannedWorkout[]): ProgramWeek {
  return { ...week, items: items.slice().sort((a, b) => a.day - b.day) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Marking things done
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A finished session counts for the same-type workout on its day, or else for the closest earlier missed one in the
 * same week. Tests and check-ins are never marked by sessions.
 */
export function markDone(week: ProgramWeek, session: Session): ProgramWeek {
  const date = sessionDate(session);
  if (!date) return week;
  if (week.items.some((i) => i.done === session.id)) return week;
  const day = dayIndex(week.weekStart, date);
  if (day < 0 || day > 6) return week;
  const type = sessionType(session);
  const same = (i: PlannedWorkout) => i.kind === 'workout' && !i.done && i.type === type;
  let target = week.items.find((i) => same(i) && i.day === day);
  if (!target) {
    for (const i of week.items) if (same(i) && i.day < day && (!target || i.day > target.day)) target = i;
  }
  if (!target) return week;
  const id = target.id;
  return { ...week, items: week.items.map((i) => (i.id === id ? { ...i, done: session.id } : i)) };
}

/** Apply every finished session to the week, oldest first. */
function applySessions(week: ProgramWeek, sessions: Session[]): ProgramWeek {
  const list = sessions
    .filter((s) => s.finishedAt)
    .slice()
    .sort((a, b) => (a.finishedAt as string).localeCompare(b.finishedAt as string) || a.id.localeCompare(b.id));
  return list.reduce((w, s) => markDone(w, s), week);
}

export function markTestDone(week: ProgramWeek, test: FitnessTestRecord): ProgramWeek {
  if (test.kind === 'practice') return week;
  const day = dayIndex(week.weekStart, test.date);
  if (day < 0 || day > 6) return week;
  const target = week.items.find((i) => i.kind === 'test' && !i.done && i.day <= day && (!i.variant || i.variant === test.kind));
  if (!target) return week;
  return { ...week, items: week.items.map((i) => (i.id === target.id ? { ...i, done: test.id } : i)) };
}

export function markCheckInDone(week: ProgramWeek, checkIn: CheckInRecord): ProgramWeek {
  // A check-in belongs to its own week and stays due until done.
  if (checkIn.weekStart !== week.weekStart) return week;
  const target = week.items.find((i) => i.kind === 'checkin' && !i.done);
  if (!target) return week;
  return { ...week, items: week.items.map((i) => (i.id === target.id ? { ...i, done: `${checkIn.weekStart}:${checkIn.kind}` } : i)) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Today / next
// ---------------------------------------------------------------------------------------------------------------------

const PRIORITY: Record<PlannedWorkout['kind'], number> = { test: 0, checkin: 1, workout: 2 };

function byPriority(a: PlannedWorkout, b: PlannedWorkout): number {
  return PRIORITY[a.kind] - PRIORITY[b.kind] || a.day - b.day;
}

/** What to do today: test, then check-in, then workout. Null when nothing is left or the program is not active. */
export function todayItem(
  program: Program,
  weeks: ProgramWeek[],
  sessions: Session[],
  today: string,
): { week: ProgramWeek; item: PlannedWorkout } | null {
  if (program.status !== 'active') return null;
  const raw = weekFor(weeks, today);
  if (!raw) return null;
  const week = applySessions(raw, sessions);
  const day = dayIndex(week.weekStart, today);
  const item = week.items.filter((i) => i.day === day && !i.done).sort(byPriority)[0];
  return item ? { week, item } : null;
}

/** The next undone item on or after today. */
export function nextItem(
  program: Program,
  weeks: ProgramWeek[],
  today: string,
): { week: ProgramWeek; item: PlannedWorkout; date: string } | null {
  if (program.status !== 'active') return null;
  let best: { week: ProgramWeek; item: PlannedWorkout; date: string } | null = null;
  for (const week of weeks) {
    for (const item of week.items) {
      if (item.done) continue;
      const date = dateOf(week.weekStart, item.day);
      if (date < today) continue;
      if (!best || date < best.date || (date === best.date && byPriority(item, best.item) < 0)) best = { week, item, date };
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------------------
// Moving items
// ---------------------------------------------------------------------------------------------------------------------

export function moveItem(
  week: ProgramWeek,
  itemId: string,
  toDay: Weekday,
  profile: CoachProfile,
): { ok: true; week: ProgramWeek } | { ok: false; rule: string } {
  const r = canMove(week, itemId, toDay, profile);
  if (!r.ok) return r;
  return {
    ok: true,
    week: withItems(
      week,
      week.items.map((i) => (i.id === itemId ? { ...i, day: toDay, moved: true } : i)),
    ),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Adjusting the current week (Requirement 6)
// ---------------------------------------------------------------------------------------------------------------------

/** True when the candidate week has no broken rule that the original week did not already have. */
function noNewViolations(before: ProgramWeek, after: ProgramWeek): boolean {
  const old = new Set(violations(before));
  return violations(after).every((v) => old.has(v));
}

/** What happened to the workout that was on the test's new day. */
type Displaced = { kind: 'none' } | { kind: 'moved'; workout: PlannedWorkout; to: number } | { kind: 'dropped'; workout: PlannedWorkout };

/**
 * Put `test` on day `d` of `target` (the test must not be in `target.items` yet). Any unfinished workout on that day is
 * moved to a later free available day, or else dropped. Returns null when the day cannot be used without a new violation.
 */
function placeTest(
  target: ProgramWeek,
  test: PlannedWorkout,
  d: number,
  profile: CoachProfile,
): { week: ProgramWeek; displaced: Displaced } | null {
  const rest = target.items;
  if (rest.some((i) => i.day === d && i.kind === 'test')) return null;
  const there = rest.filter((i) => i.day === d && i.kind === 'workout');
  const placed = { ...test, day: d as Weekday, moved: true };
  if (there.length === 0) {
    const cand = withItems(target, [...rest, placed]);
    return noNewViolations(target, cand) ? { week: cand, displaced: { kind: 'none' } } : null;
  }
  // A workout is in the way: send it to a later free day, or drop it (tests take priority).
  if (there.length !== 1 || there[0].done) return null;
  const w = there[0];
  for (let e = d + 1; e <= 6; e++) {
    if (!profile.days.includes(e as Weekday)) continue;
    if (rest.some((i) => i.id !== w.id && i.day === e && i.kind !== 'checkin')) continue;
    const cand = withItems(target, [...rest.filter((i) => i.id !== w.id), placed, { ...w, day: e as Weekday, moved: true }]);
    if (noNewViolations(target, cand)) return { week: cand, displaced: { kind: 'moved', workout: w, to: e } };
  }
  const dropped = withItems(target, [...rest.filter((i) => i.id !== w.id), placed]);
  return noNewViolations(target, dropped) ? { week: dropped, displaced: { kind: 'dropped', workout: w } } : null;
}

const DUE_MSG = "Your Physical Fitness Test is due; take it when you're ready.";

/**
 * A missed test is moved to the first legal day from today, else carried to the first legal day of the next Program
 * week, else (last week) placed on today. Tests are never dropped and never left in the past.
 */
function moveTest(
  week: ProgramWeek,
  next: ProgramWeek | undefined,
  test: PlannedWorkout,
  todayIdx: number,
  profile: CoachProfile,
): { week: ProgramWeek; next?: ProgramWeek; msgs: string[] } {
  const rest: ProgramWeek = withItems(week, week.items.filter((i) => i.id !== test.id));
  const from = DAY_NAMES[test.day];

  // 1. A legal day left in this week (judged against the week without the test).
  for (let d = Math.max(0, todayIdx); d <= 6; d++) {
    const r = placeTest(rest, test, d, profile);
    if (!r) continue;
    const to = DAY_NAMES[d];
    const x = r.displaced;
    if (x.kind === 'none') return { week: r.week, msgs: [`Moved ${label(test)} from ${from} to ${to}.`] };
    if (x.kind === 'moved') {
      return { week: r.week, msgs: [`Moved ${label(test)} from ${from} to ${to} and ${label(x.workout)} to ${DAY_NAMES[x.to]}.`] };
    }
    return {
      week: r.week,
      msgs: [`Moved ${label(test)} from ${from} to ${to}. Dropped ${label(x.workout)} on ${to} to make room for your Physical Fitness Test.`],
    };
  }

  // 2. Carry it to the next week: first available day, else any day.
  if (next) {
    const preferred = [0, 1, 2, 3, 4, 5, 6].filter((d) => profile.days.includes(d as Weekday));
    const others = [0, 1, 2, 3, 4, 5, 6].filter((d) => !profile.days.includes(d as Weekday));
    for (const d of [...preferred, ...others]) {
      const r = placeTest(next, test, d, profile);
      if (!r) continue;
      const to = DAY_NAMES[d];
      let msg = `Moved ${label(test)} to ${to}, ${dateOf(next.weekStart, d)} (next week).`;
      if (r.displaced.kind === 'dropped') msg += ` Dropped ${label(r.displaced.workout)} on ${to} to make room.`;
      if (r.displaced.kind === 'moved') msg += ` Moved ${label(r.displaced.workout)} to ${DAY_NAMES[r.displaced.to]}.`;
      return { week: rest, next: r.week, msgs: [msg] };
    }
  }

  // 3. Last week (or nowhere to go): today, even next to a finished workout. Undone workouts in the way are dropped.
  const d = Math.max(0, todayIdx);
  const msgs: string[] = [];
  const hardNear = (i: PlannedWorkout) => i.kind === 'workout' && !i.done && i.intensity === 'hard' && i.day === d + 1;
  const inWay = (i: PlannedWorkout) => i.kind === 'workout' && !i.done && i.day === d;
  for (const i of rest.items) {
    if (inWay(i)) msgs.push(`Dropped ${label(i)} on ${DAY_NAMES[d]} to make room for your Physical Fitness Test.`);
    else if (hardNear(i)) msgs.push(`Dropped ${label(i)} on ${DAY_NAMES[i.day]} (too close to your Physical Fitness Test).`);
  }
  const items = rest.items.filter((i) => !inWay(i) && !hardNear(i));
  const placed = { ...test, day: d as Weekday, moved: true };
  return { week: withItems(week, [...items, placed]), msgs: [DUE_MSG, ...msgs] };
}

/**
 * Re-plan the missed workouts of the current week. Only the week that contains today changes. Missed Physical Fitness Tests always move
 * (Requirement 6). With `profile.adjust` off, missed workouts stay as they are (the UI shows them as missed).
 */
export function adjustProgram(
  program: Program,
  weeks: ProgramWeek[],
  profile: CoachProfile,
  sessions: Session[],
  today: string,
): { weeks: ProgramWeek[]; changes: string[] } {
  const none = { weeks, changes: [] as string[] };
  if (program.status !== 'active') return none;
  const cur = weekFor(weeks, today);
  if (!cur) return none;
  const todayIdx = dayIndex(cur.weekStart, today);
  // With adjusting off, only missed Physical Fitness Tests move; workouts stay exactly as they are.
  let week = profile.adjust ? applySessions(cur, sessions) : cur;
  const nextOrig: ProgramWeek | undefined = weeks[weeks.indexOf(cur) + 1];
  let next = nextOrig;
  const changes: string[] = [];

  const finished = sessions.filter((s) => {
    const d = sessionDate(s);
    if (!d) return false;
    const i = dayIndex(cur.weekStart, d);
    return i >= 0 && i <= 6;
  }).length;
  const isMissed = (i: PlannedWorkout) => !i.done && i.day < todayIdx;

  // Tests first: they are never dropped.
  for (const t of week.items.filter((i) => i.kind === 'test' && isMissed(i)).sort((a, b) => a.day - b.day)) {
    const r = moveTest(week, next, t, todayIdx, profile);
    week = r.week;
    if (r.next) next = r.next;
    changes.push(...r.msgs);
  }

  const missed = (profile.adjust ? week.items : []).filter((i) => i.kind === 'workout' && isMissed(i)).sort((a, b) => a.day - b.day);
  for (const m of missed) {
    const planned = week.items.filter((i) => i.kind === 'workout' && !i.done && i.day >= todayIdx).length;
    let result: string | undefined;
    if (finished + planned < profile.perWeek) {
      for (let d = todayIdx; d <= 6; d++) {
        if (!profile.days.includes(d as Weekday)) continue;
        if (week.items.some((i) => i.id !== m.id && i.kind !== 'checkin' && i.day === d)) continue;
        if (!canMove(week, m.id, d as Weekday, profile).ok) continue;
        week = withItems(
          week,
          week.items.map((i) => (i.id === m.id ? { ...i, day: d as Weekday, moved: true } : i)),
        );
        result = `Moved ${label(m)} from ${DAY_NAMES[m.day]} to ${DAY_NAMES[d]}.`;
        break;
      }
    }
    if (!result) {
      week = withItems(
        week,
        week.items.filter((i) => i.id !== m.id),
      );
      result =
        finished + planned >= profile.perWeek
          ? `Dropped ${label(m)} (you are already at your weekly goal).`
          : `Dropped ${label(m)} (no day left this week).`;
    }
    changes.push(result);
  }

  if (changes.length === 0) return none;
  return { weeks: weeks.map((w) => (w === cur ? week : w === nextOrig && next ? next : w)), changes };
}

// ---------------------------------------------------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------------------------------------------------

export function weekProgress(
  week: ProgramWeek,
  sessions: Session[],
  today: string,
): { planned: number; done: number; missed: number; extra: number } {
  const workouts = week.items.filter((i) => i.kind === 'workout');
  const matched = new Set(week.items.map((i) => i.done).filter(Boolean));
  const extra = sessions.filter((s) => {
    const d = sessionDate(s);
    if (!d) return false;
    const i = dayIndex(week.weekStart, d);
    return i >= 0 && i <= 6 && !matched.has(s.id);
  }).length;
  const todayIdx = dayIndex(week.weekStart, today);
  return {
    planned: workouts.length,
    done: workouts.filter((i) => i.done).length,
    missed: workouts.filter((i) => !i.done && i.day < todayIdx).length,
    extra,
  };
}
