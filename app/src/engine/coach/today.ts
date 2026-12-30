/**
 * What the Today screen and the Home plan card show (Requirements 5.1 to 5.7). Pure: callers pass `today` as a local
 * YYYY-MM-DD string and nothing here reads a clock or storage.
 */
import type { Session, TrainingType } from '../types';
import { adjustProgram, dayIndex, nextItem, weekFor } from './adapt';
import { planCaliDrills, type CaliPlan } from './caliPlan';
import { dueTest, type DueTest } from './due';
import { checkInKindFor, displayWeeks, itemName } from './myProgram';
import { addDays } from './program';
import { defaultProfile, type CheckInRecord, type CoachProfile, type FitnessTestRecord, type PlannedWorkout, type Program, type ProgramWeek } from './types';

/** Everything that is planned for today, before choosing what to show first. */
export interface DayPlan {
  /** The Program week that contains today (null before the first or after the last week). */
  week: ProgramWeek | null;
  /** A scheduled fitness test that is due (today or earlier) and not taken. */
  test: DueTest | null;
  /** The weekly check-in of the current week, when it is due and not done. */
  checkIn: { weekStart: string; kind: CheckInRecord['kind'] } | null;
  /** Today's workout when it is not done yet. */
  workout: PlannedWorkout | null;
  /** True when a workout was planned for today and it is done. */
  workoutDone: boolean;
  /** The planned drills when today's workout is Calisthenics. */
  cali?: CaliPlan;
  /** The next undone item after today (tomorrow or later). */
  upcoming: { item: PlannedWorkout; date: string } | null;
}

/** Null when there is no active Program. */
export function dayPlan(
  program: Program | undefined,
  weeks: ProgramWeek[],
  sessions: Session[],
  tests: FitnessTestRecord[],
  checkIns: CheckInRecord[],
  today: string,
  profile?: CoachProfile,
): DayPlan | null {
  if (!program || program.status !== 'active') return null;
  const mine = weeks.filter((w) => w.programId === program.id);
  const shown = displayWeeks(mine, sessions, tests, checkIns);
  const week = weekFor(shown, today) ?? null;
  const test = dueTest(program, shown, today);
  let checkIn: DayPlan['checkIn'] = null;
  let workout: PlannedWorkout | null = null;
  let workoutDone = false;
  if (week) {
    const day = dayIndex(week.weekStart, today);
    if (week.items.some((i) => i.kind === 'checkin' && !i.done && i.day <= day)) {
      checkIn = { weekStart: week.weekStart, kind: checkInKindFor(program, week) };
    }
    const todays = week.items.filter((i) => i.kind === 'workout' && i.day === day).sort((a, b) => a.id.localeCompare(b.id));
    workout = todays.find((i) => !i.done) ?? null;
    workoutDone = !workout && todays.length > 0;
  }
  const next = nextItem(program, shown, addDays(today, 1));
  const cali = workout && workout.type === 'calisthenics' ? planCaliDrills(shown, profile ?? defaultProfile(3), today).get(workout.id) : undefined;
  return { week, test, checkIn, workout, workoutDone, cali, upcoming: next ? { item: next.item, date: next.date } : null };
}

export type TodayView =
  | { kind: 'test'; plan: DayPlan; test: DueTest }
  | { kind: 'checkin'; plan: DayPlan; checkIn: { weekStart: string; kind: CheckInRecord['kind'] } }
  | { kind: 'workout'; plan: DayPlan; item: PlannedWorkout }
  | { kind: 'rest'; plan: DayPlan }
  | { kind: 'done'; plan: DayPlan };

/** What the Today screen leads with: a due test, then a due check-in, then today's workout, else rest or done. */
export function todayView(plan: DayPlan): TodayView {
  if (plan.test) return { kind: 'test', plan, test: plan.test };
  if (plan.checkIn) return { kind: 'checkin', plan, checkIn: plan.checkIn };
  if (plan.workout) return { kind: 'workout', plan, item: plan.workout };
  return plan.workoutDone ? { kind: 'done', plan } : { kind: 'rest', plan };
}

/** True when the Today screen is not shown yet today. `flag` is the stored YYYY-MM-DD, or null. */
export function isNewDay(flag: string | null | undefined, today: string): boolean {
  return flag !== today;
}

/** The Today screen is skipped when today's workout is already done and nothing else is due (Requirement 5.5). */
export function showsToday(view: TodayView | null): boolean {
  return !!view && view.kind !== 'done' && !(view.kind === 'rest' && !view.plan.week);
}

/** Returns a function that is true the first time it sees a date and false after that for the same date. */
export function createDailyOnce(): (today: string) => boolean {
  let last: string | null = null;
  return (today) => {
    if (last === today) return false;
    last = today;
    return true;
  };
}

/** Index of the wheel item for a type (0 when the type is missing or unknown). */
export function wheelIndexFor(type: TrainingType | undefined, order: readonly TrainingType[]): number {
  const i = type ? order.indexOf(type) : -1;
  return i < 0 ? 0 : i;
}

/**
 * The daily pass (Requirements 5.7, 6): fill in what was finished in the current week, then re-plan missed items.
 * Returns only the weeks that differ from the stored ones, and the messages to show once.
 */
export function dailyPass(
  program: Program,
  stored: ProgramWeek[],
  profile: CoachProfile,
  sessions: Session[],
  tests: FitnessTestRecord[],
  checkIns: CheckInRecord[],
  today: string,
): { changed: ProgramWeek[]; changes: string[] } {
  if (program.status !== 'active') return { changed: [], changes: [] };
  const weeks = stored.filter((w) => w.programId === program.id);
  const cur = weekFor(weeks, today);
  const marked = cur ? weeks.map((w) => (w === cur ? displayWeeks([w], sessions, tests, checkIns)[0] : w)) : weeks;
  const r = adjustProgram(program, marked, profile, sessions, today);
  const changed = r.weeks.filter((w, i) => JSON.stringify(w) !== JSON.stringify(weeks[i]));
  return { changed, changes: r.changes };
}

export const TODAY_FLAG_KEY = (sub: string) => `gv.${sub}.today`;

/** "Tomorrow: Run", or "Next: Run, 2025-06-05" style text for the first item after today. */
export function upcomingLine(up: DayPlan['upcoming'], today: string, dayName: (date: string) => string): string | null {
  if (!up) return null;
  const name = itemName(up.item);
  return up.date === addDays(today, 1) ? `Tomorrow: ${name}` : `Next: ${name}, ${dayName(up.date)}`;
}
