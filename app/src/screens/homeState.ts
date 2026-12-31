/**
 * Pure helpers for the Home track (Requirement 3): greeting, Program progress, which card Home shows, the rows of the
 * week track and their text. Nothing here reads a clock, storage or the screen; callers pass `today` (YYYY-MM-DD).
 */
import { distanceIn } from '../engine/run';
import type { DistUnit } from '../engine/run';
import type { Session } from '../engine/types';
import { dateOf, dayIndex, nextItem, todayItem, weekFor } from '../engine/coach/adapt';
import { caliPlanLabel, type CaliPlan } from '../engine/coach/caliPlan';
import { displayWeeks, itemState, PHASE_LABEL, programEnd } from '../engine/coach/myProgram';
import { PHYSICAL_FITNESS_TEST, plannedTestLabel } from '../engine/coach/fitnessTestLabels';
import { addDays } from '../engine/coach/program';
import type { CheckInRecord, FitnessTestRecord, PlannedWorkout, Program, ProgramWeek } from '../engine/coach/types';
import { fmtShort } from '../format';

export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** "Morning, Danny": Morning before 12, Afternoon before 17, else Evening. No name gives just the part of the day. */
export function greetingFor(hour: number, firstName?: string): string {
  const part = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
  const name = firstName?.trim();
  return name ? `${part}, ${name}` : part;
}

// ---------------------------------------------------------------------------------------------------------------------
// Program progress
// ---------------------------------------------------------------------------------------------------------------------

export interface ProgressSpan {
  /** First and last day of the bar (YYYY-MM-DD). */
  start: string;
  end: string;
  /** True when the dates are the pre-test and post-test dates. */
  startIsTest: boolean;
  endIsTest: boolean;
}

function testDate(weeks: ProgramWeek[], variant: 'pre' | 'post'): string | null {
  for (const w of weeks) {
    const t = w.items.find((i) => i.kind === 'test' && (variant === 'post' ? i.variant === 'post' : i.variant === 'pre' || !i.variant));
    if (t) return dateOf(w.weekStart, t.day);
  }
  return null;
}

/** The two dates of the progress bar: pre-test (else the Program start) to post-test (else the last day). */
export function progressSpan(program: Program, weeks: ProgramWeek[]): ProgressSpan | null {
  const pre = testDate(weeks, 'pre');
  const post = testDate(weeks, 'post');
  const start = pre ?? program.startDate;
  const end = post ?? programEnd(weeks);
  if (!end) return null;
  return { start, end, startIsTest: !!pre, endIsTest: !!post };
}

/**
 * The part of the Program that has passed, from 0 to 1, by date: from the start date to the end date of
 * `progressSpan`. A paused Program stays where it was paused; a complete Program is 1.
 */
export function programProgress(program: Program, weeks: ProgramWeek[], today: string): number {
  if (program.status === 'complete') return 1;
  const span = progressSpan(program, weeks);
  if (!span) return 0;
  let asOf = today;
  if (program.status === 'paused' && program.pausedAt) {
    const p = program.pausedAt.slice(0, 10);
    if (p < asOf) asOf = p;
  }
  const total = dayIndex(span.start, span.end);
  if (total <= 0) return asOf >= span.end ? 1 : 0;
  return Math.min(1, Math.max(0, dayIndex(span.start, asOf) / total));
}

/** "Start test · Jan 5" and "Finish test · Mar 27". */
export function progressLabels(program: Program, weeks: ProgramWeek[]): { left: string; right: string } {
  const span = progressSpan(program, weeks);
  if (!span) return { left: `Start · ${fmtShort(program.startDate)}`, right: '' };
  return {
    left: `${span.startIsTest ? plannedTestLabel('pre') : 'Start'} · ${fmtShort(span.start)}`,
    right: `${span.endIsTest ? plannedTestLabel('post') : 'Finish'} · ${fmtShort(span.end)}`,
  };
}

/** "Week 3 of 12 · Foundation", or a short line when no week contains today. */
export function weekLine(program: Program, weeks: ProgramWeek[], today: string): string {
  const cur = weekFor(weeks, today);
  if (program.status === 'paused') return cur && cur.n > 0 ? `Week ${cur.n} of ${program.weeks} · Paused` : 'Paused';
  if (cur) return cur.n === 0 ? `Start week · ${PHASE_LABEL[cur.phase]}` : `Week ${cur.n} of ${program.weeks} · ${PHASE_LABEL[cur.phase]}`;
  const first = weeks.reduce<ProgramWeek | null>((a, b) => (!a || b.weekStart < a.weekStart ? b : a), null);
  if (first && today < first.weekStart) return `Starts ${fmtShort(first.weekStart)}`;
  return 'Program ended';
}

// ---------------------------------------------------------------------------------------------------------------------
// What Home shows
// ---------------------------------------------------------------------------------------------------------------------

export interface HomeState {
  /** planned: today has something to do; done: today's item is finished; rest: nothing today; none: no active Program. */
  kind: 'planned' | 'done' | 'rest' | 'none';
  /** The items of the week that contains today, in day order (tests, then workouts, then check-ins on a day). */
  items: PlannedWorkout[];
  /** The week that contains today. */
  week?: ProgramWeek;
  /** planned: what Start starts (the same item as `todayItem` in engine/coach/adapt.ts). */
  todayItem?: PlannedWorkout;
  /** done: the finished item the card shows the result of. */
  doneItem?: PlannedWorkout;
  /** The next undone item after today, and its date. */
  next?: { item: PlannedWorkout; date: string };
  /** The Program is paused: treated like a rest day. */
  paused?: boolean;
}

const KIND_RANK: Record<PlannedWorkout['kind'], number> = { test: 0, workout: 1, checkin: 2 };
const byDay = (a: PlannedWorkout, b: PlannedWorkout) => a.day - b.day || KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.id.localeCompare(b.id);

/** Chooses the Home state. `weeks` are the stored weeks (any Program); done marks come from sessions, tests and check-ins. */
export function homeState(
  program: Program | undefined,
  weeks: ProgramWeek[],
  sessions: Session[],
  tests: FitnessTestRecord[],
  checkIns: CheckInRecord[],
  today: string,
): HomeState {
  if (!program || program.status === 'complete') return { kind: 'none', items: [] };
  const mine = weeks.filter((w) => w.programId === program.id);
  const shown = displayWeeks(mine, sessions, tests, checkIns);
  const week = weekFor(shown, today);
  const items = week ? week.items.slice().sort(byDay) : [];
  if (program.status === 'paused') return { kind: 'rest', items, week, paused: true };
  const nx = nextItem(program, shown, addDays(today, 1));
  const next = nx ? { item: nx.item, date: nx.date } : undefined;
  const t = todayItem(program, shown, sessions, today);
  if (t) return { kind: 'planned', items, week, todayItem: t.item, next };
  if (week) {
    const idx = dayIndex(week.weekStart, today);
    const finished = items.filter((i) => i.day === idx && i.done);
    if (finished.length) return { kind: 'done', items, week, doneItem: finished.find((i) => i.kind === 'workout') ?? finished[0], next };
  }
  return { kind: 'rest', items, week, next };
}

export type RowState = 'done' | 'today' | 'upcoming' | 'missed';
export type TrackRow =
  /** An item of the week as a plain row. */
  | { kind: 'item'; item: PlannedWorkout; state: RowState; upNext: boolean }
  /** Today's card; `state` is the node style (done for "Done for today", else today). */
  | { kind: 'card'; item?: PlannedWorkout; state: 'done' | 'today' };

/** The track top to bottom: the week's items in day order, with today's card in the place of today's item. */
export function trackRows(state: HomeState, today: string): TrackRow[] {
  const week = state.week;
  if (!week) return state.kind === 'none' ? [] : [{ kind: 'card', state: 'today' }];
  const cardId = state.todayItem?.id ?? state.doneItem?.id;
  const idx = dayIndex(week.weekStart, today);
  const upNextId = state.kind === 'done' ? state.next?.item.id : undefined;
  const rows: TrackRow[] = [];
  let placed = false;
  for (const item of state.items) {
    if (item.id === cardId) {
      rows.push({ kind: 'card', item, state: state.kind === 'done' ? 'done' : 'today' });
      placed = true;
      continue;
    }
    if (!cardId && !placed && item.day >= idx) {
      rows.push({ kind: 'card', state: 'today' });
      placed = true;
    }
    const s = itemState(week, item, today);
    rows.push({ kind: 'item', item, state: s === 'planned' ? 'upcoming' : s, upNext: item.id === upNextId });
  }
  if (!placed) rows.push({ kind: 'card', state: 'today' });
  return rows;
}

// ---------------------------------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------------------------------

/** What the detail lines need to know besides the item. */
export interface DetailCtx {
  sessions: Session[];
  tests: FitnessTestRecord[];
  /** Planned drills of Calisthenics items (planCaliDrills). */
  cali: Map<string, CaliPlan>;
  runUnit: DistUnit;
  /** The Strength plan day name of one item (the next one to start), when known. */
  strength?: { itemId: string; day: string };
}

/** The weekday of a YYYY-MM-DD date, 0 = Monday. */
export function weekdayOf(date: string): number {
  return (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
}

/** The name a row shows ("Run", "Yoga", "Basketball", "Pre-test", "Check-in"). */
export function rowName(item: PlannedWorkout): string {
  if (item.kind === 'test') return plannedTestLabel(item.variant);
  if (item.kind === 'checkin') return 'Check-in';
  switch (item.type) {
    case 'strength':
      return 'Strength';
    case 'jump':
      return 'Plyometrics';
    case 'calisthenics':
      return 'Calisthenics';
    case 'yoga':
      return 'Yoga';
    case 'hoops':
      return 'Basketball';
    case 'run':
      return 'Run';
    default:
      return 'Workout';
  }
}

/** The detail of an item that is not done yet: "Push day · up to 45 min", "Conditioning Drill 2 · 30 min". */
export function plannedDetail(item: PlannedWorkout, ctx: DetailCtx): string {
  const min = `${item.minutes} min`;
  if (item.kind === 'test') return PHYSICAL_FITNESS_TEST;
  if (item.kind === 'checkin') return `Weigh-in and photos · 2 min`;
  switch (item.type) {
    case 'strength': {
      const day = ctx.strength && ctx.strength.itemId === item.id ? ctx.strength.day : null;
      return `${day ? `${day} · ` : ''}up to ${min}`;
    }
    case 'calisthenics': {
      const plan = ctx.cali.get(item.id);
      return `${plan ? caliPlanLabel(plan) : 'Calisthenics'} · ${min}`;
    }
    case 'yoga':
      return `${item.variant === 'full' ? 'Full flow' : 'Short flow'} · ${min}`;
    case 'hoops':
      return `${item.variant === 'open' ? 'Open play' : 'Skill drills'} · ${min}`;
    case 'run':
      return item.variant === 'speed' ? `Intervals · ${min}` : min;
    default:
      return min;
  }
}

/** The result of a finished item: "Done · 2.1 mi", "Done · 32 min", or just "Done". */
export function resultDetail(item: PlannedWorkout, ctx: DetailCtx): string {
  if (item.kind === 'test') {
    const t = ctx.tests.find((x) => x.id === item.done);
    return t?.points ? `Done · ${t.points.total} points` : 'Done';
  }
  if (item.kind === 'checkin') return 'Done';
  const s = ctx.sessions.find((x) => x.id === item.done);
  if (!s) return 'Done';
  if (s.type === 'run' && s.runData && s.runData.distanceM > 0) {
    const d = distanceIn({ distanceM: s.runData.distanceM, unit: ctx.runUnit });
    return `Done · ${d.toFixed(1)} ${ctx.runUnit}`;
  }
  const sec = s.durationSec ?? (s.finishedAt ? Math.round((Date.parse(s.finishedAt) - Date.parse(s.startedAt)) / 1000) : 0);
  return sec > 0 ? `Done · ${Math.max(1, Math.round(sec / 60))} min` : 'Done';
}

/** The detail line of a row: the result when done, else the plan. */
export function rowDetail(item: PlannedWorkout, ctx: DetailCtx): string {
  return item.done ? resultDetail(item, ctx) : plannedDetail(item, ctx);
}

/** "Next: Thu · Calisthenics". */
export function nextLine(next: { item: PlannedWorkout; date: string }): string {
  return `Next: ${DAY_SHORT[weekdayOf(next.date)]} · ${rowName(next.item)}`;
}
