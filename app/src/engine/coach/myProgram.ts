/**
 * Pure helpers for the My Program screen (Requirements 4.6, 4.8, 4.9, 5.8, 9). No clock: callers pass `today`.
 * Dates are YYYY-MM-DD strings in local time. Wording is neutral: numbers only.
 */
import { formatRun } from '../testScore';
import { fmtShort } from '../../format';
import type { Session } from '../types';
import { dateOf, markCheckInDone, markDone, markTestDone, moveItem, weekFor } from './adapt';
import { addDays } from './program';
import type { CheckInRecord, CoachProfile, FitnessTestRecord, PlannedWorkout, PlanType, Program, ProgramWeek, Weekday } from './types';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

const TYPE_LABEL: Record<PlanType, string> = {
  strength: 'Strength',
  jump: 'Plyometrics',
  hoops: 'Basketball',
  run: 'Run',
  calisthenics: 'Calisthenics',
  yoga: 'Yoga',
};
export const PHASE_LABEL: Record<ProgramWeek['phase'], string> = {
  foundation: 'Foundation',
  build: 'Build',
  peak: 'Peak',
  taper: 'Taper',
  test: 'Test',
};
export const TEST_KIND_LABEL: Record<FitnessTestRecord['kind'], string> = {
  pre: 'Pre-test',
  mid: 'Mid-test',
  post: 'Post-test',
  practice: 'Practice test',
};

/** Name of a planned item as the weeks list shows it. */
export function itemName(it: PlannedWorkout): string {
  if (it.kind === 'test') return it.variant === 'mid' ? 'Mid-test' : it.variant === 'post' ? 'Post-test' : 'Pre-test';
  if (it.kind === 'checkin') return 'Check-in';
  if (!it.type) return 'Workout';
  if (it.type === 'run' && it.variant === 'speed') return 'Speed run';
  if (it.type === 'yoga' && it.variant === 'short') return 'Yoga (short)';
  if (it.type === 'hoops' && it.variant === 'drills') return 'Basketball drills';
  if (it.type === 'hoops' && it.variant === 'open') return 'Open play';
  return TYPE_LABEL[it.type];
}

export function weekLabel(w: ProgramWeek): string {
  return w.n === 0 ? 'Start' : `Week ${w.n}`;
}
export function weekRange(w: ProgramWeek): string {
  return `${fmtShort(w.weekStart)} – ${fmtShort(addDays(w.weekStart, 6))}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Done / missed state
// ---------------------------------------------------------------------------------------------------------------------

/**
 * The weeks with `done` filled in from what really happened: finished sessions (same type, same day or an earlier
 * missed one), the program's scheduled tests and the check-ins. Stored weeks are not changed.
 */
export function displayWeeks(weeks: ProgramWeek[], sessions: Session[], tests: FitnessTestRecord[], checkIns: CheckInRecord[]): ProgramWeek[] {
  const fin = sessions
    .filter((s) => s.finishedAt)
    .slice()
    .sort((a, b) => (a.finishedAt as string).localeCompare(b.finishedAt as string) || a.id.localeCompare(b.id));
  const ts = tests.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return weeks.map((week) => {
    let w = week;
    for (const s of fin) w = markDone(w, s);
    for (const t of ts) if (t.programId === week.programId) w = markTestDone(w, t);
    for (const c of checkIns) w = markCheckInDone(w, c);
    return w;
  });
}

export type ItemState = 'done' | 'missed' | 'today' | 'planned';
export function itemState(week: ProgramWeek, item: PlannedWorkout, today: string): ItemState {
  if (item.done) return 'done';
  const date = dateOf(week.weekStart, item.day);
  if (date < today) return 'missed';
  return date === today ? 'today' : 'planned';
}

export interface StripCell {
  day: number;
  date: string;
  state: ItemState | 'rest';
  kind?: PlannedWorkout['kind'];
  type?: PlanType;
  label: string;
}
const KIND_RANK: Record<PlannedWorkout['kind'], number> = { test: 0, workout: 1, checkin: 2 };

/** Seven cells, Monday first. A day with several items shows the test, else the workout, else the check-in. */
export function weekStrip(week: ProgramWeek, today: string): StripCell[] {
  return [0, 1, 2, 3, 4, 5, 6].map((day) => {
    const date = dateOf(week.weekStart, day);
    const item = week.items.filter((i) => i.day === day).sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind])[0];
    if (!item) return { day, date, state: 'rest' as const, label: `${DAY_NAMES[day]}: rest` };
    const state = itemState(week, item, today);
    return { day, date, state, kind: item.kind, type: item.type, label: `${DAY_NAMES[day]}: ${itemName(item)}, ${state === 'planned' ? 'planned' : state}` };
  });
}

export function workoutTotals(weeks: ProgramWeek[]): { planned: number; finished: number } {
  let planned = 0;
  let finished = 0;
  for (const w of weeks) {
    for (const i of w.items) {
      if (i.kind !== 'workout') continue;
      planned++;
      if (i.done) finished++;
    }
  }
  return { planned, finished };
}

// ---------------------------------------------------------------------------------------------------------------------
// Header and dates
// ---------------------------------------------------------------------------------------------------------------------

/** The last day of the last week, or null without weeks. */
export function programEnd(weeks: ProgramWeek[]): string | null {
  if (!weeks.length) return null;
  const last = weeks.reduce((a, b) => (b.n > a.n ? b : a));
  return addDays(last.weekStart, 6);
}

/** "12-week program · Week 5 of 12 · Build" and the like. */
export function headerLine(program: Program, weeks: ProgramWeek[], today: string): string {
  const base = `${program.weeks}-week program`;
  if (program.status === 'paused') return `${base} · Paused`;
  const cur = weekFor(weeks, today);
  if (cur) {
    return cur.n === 0 ? `${base} · Starting test week` : `${base} · Week ${cur.n} of ${program.weeks} · ${PHASE_LABEL[cur.phase]}`;
  }
  const first = weeks.reduce<ProgramWeek | null>((a, b) => (!a || b.weekStart < a.weekStart ? b : a), null);
  const end = programEnd(weeks);
  if (first && today < first.weekStart) return `${base} · Starts ${fmtShort(first.weekStart)}`;
  if (end && today > end) return `${base} · Program ended`;
  return base;
}

/** The date of the post-test, if the program has one. */
export function postTestDate(weeks: ProgramWeek[]): string | null {
  for (const w of weeks) {
    const t = w.items.find((i) => i.kind === 'test' && i.variant === 'post');
    if (t) return dateOf(w.weekStart, t.day);
  }
  return null;
}

/** The first undone item of a kind, with its date; `due` when that date is today or earlier. */
export function nextOfKind(weeks: ProgramWeek[], kind: 'test' | 'checkin', today: string): { date: string; due: boolean; name: string } | null {
  let best: { date: string; name: string } | null = null;
  for (const w of weeks) {
    for (const i of w.items) {
      if (i.kind !== kind || i.done) continue;
      const date = dateOf(w.weekStart, i.day);
      if (!best || date < best.date) best = { date, name: itemName(i) };
    }
  }
  return best ? { ...best, due: best.date <= today } : null;
}

/** Which check-in a program week holds: Start (the first one), End (last week), else Weekly. */
export function checkInKindFor(program: Program, week: ProgramWeek): CheckInRecord['kind'] {
  if (week.n === 0 || (week.n === 1 && program.testChoice === 'week1')) return 'start';
  if (week.n === program.weeks) return 'end';
  return 'weekly';
}

/** Which week the list opens on: the current one, else the first (before the start) or the last (after the end). */
export function currentWeekN(weeks: ProgramWeek[], today: string): number | null {
  const cur = weekFor(weeks, today);
  if (cur) return cur.n;
  if (!weeks.length) return null;
  const sorted = weeks.slice().sort((a, b) => a.n - b.n);
  return today < sorted[0].weekStart ? sorted[0].n : sorted[sorted.length - 1].n;
}

// ---------------------------------------------------------------------------------------------------------------------
// Program complete
// ---------------------------------------------------------------------------------------------------------------------

/** True when the post-test is done, the program was marked complete, or the end date has passed (not while paused). */
export function isProgramComplete(program: Program, weeks: ProgramWeek[], tests: FitnessTestRecord[], today: string): boolean {
  if (program.status === 'complete') return true;
  if (tests.some((t) => t.programId === program.id && t.kind === 'post')) return true;
  if (program.status === 'paused') return false;
  const end = programEnd(weeks);
  return !!end && today > end;
}

// ---------------------------------------------------------------------------------------------------------------------
// Test comparison
// ---------------------------------------------------------------------------------------------------------------------

export type TestEvent = 'pushups' | 'situps' | 'run';

export interface EventCompare {
  event: TestEvent;
  start: number | null;
  latest: number | null;
  /** Raw change (repetitions, or seconds for the run); null when either result is missing. */
  delta: number | null;
  pointsDelta: number | null;
}

/** First and latest test (by date); null with fewer than two tests. */
export function comparisonPair(tests: FitnessTestRecord[]): { start: FitnessTestRecord; latest: FitnessTestRecord } | null {
  if (tests.length < 2) return null;
  const sorted = tests.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const start = sorted[0];
  const latest = sorted[sorted.length - 1];
  return start.id === latest.id ? null : { start, latest };
}

const rawOf = (t: FitnessTestRecord, e: TestEvent): number | null => (e === 'run' ? t.raw.runSeconds : t.raw[e]);

export function compareTests(start: FitnessTestRecord, latest: FitnessTestRecord): { events: EventCompare[]; totalDelta: number | null } {
  const events = (['pushups', 'situps', 'run'] as const).map((event): EventCompare => {
    const a = rawOf(start, event);
    const b = rawOf(latest, event);
    const pa = start.points?.[event];
    const pb = latest.points?.[event];
    return {
      event,
      start: a,
      latest: b,
      delta: a == null || b == null ? null : b - a,
      pointsDelta: pa == null || pb == null ? null : pb - pa,
    };
  });
  const totalDelta = start.points && latest.points ? latest.points.total - start.points.total : null;
  return { events, totalDelta };
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** "+12 push-ups", "-3 sit-ups", "-0:45 on the run", "no change". Neutral wording. */
export function deltaText(event: TestEvent, delta: number): string {
  if (delta === 0) return 'no change';
  if (event === 'run') return `${delta < 0 ? '-' : '+'}${formatRun(Math.abs(delta))} on the run`;
  const unit = event === 'pushups' ? 'push-up' : 'sit-up';
  return `${signed(delta)} ${unit}${Math.abs(delta) === 1 ? '' : 's'}`;
}

/** "+8 points", "-1 point", "no change". */
export function pointsText(delta: number): string {
  if (delta === 0) return 'no change';
  return `${signed(delta)} point${Math.abs(delta) === 1 ? '' : 's'}`;
}

/** A raw result as text: "42", "16:15", or "–" when missing. */
export function rawText(event: TestEvent, v: number | null): string {
  if (v == null) return '–';
  return event === 'run' ? formatRun(v) : String(v);
}

// ---------------------------------------------------------------------------------------------------------------------
// Moving and rest days
// ---------------------------------------------------------------------------------------------------------------------

export interface MoveOption {
  day: Weekday;
  date: string;
  ok: boolean;
  rule?: string;
}

/** Whether an item can still be moved: an undone workout dated today or later. */
export function canOfferMove(week: ProgramWeek, item: PlannedWorkout, today: string): boolean {
  return item.kind === 'workout' && !item.done && dateOf(week.weekStart, item.day) >= today;
}

/** Every other day of the week from today on, with the Planner's answer for each. */
export function moveOptions(week: ProgramWeek, item: PlannedWorkout, profile: CoachProfile, today: string): MoveOption[] {
  const out: MoveOption[] = [];
  for (let d = 0; d <= 6; d++) {
    const date = dateOf(week.weekStart, d);
    if (d === item.day || date < today) continue;
    const r = moveItem(week, item.id, d as Weekday, profile);
    out.push({ day: d as Weekday, date, ok: r.ok, ...(r.ok ? {} : { rule: r.rule }) });
  }
  return out;
}

/** Remove the item and record a note. */
export function makeRestDay(week: ProgramWeek, itemId: string): ProgramWeek {
  const item = week.items.find((i) => i.id === itemId);
  if (!item) return week;
  return {
    ...week,
    items: week.items.filter((i) => i.id !== itemId),
    notes: [...week.notes, `${itemName(item)} on ${DAY_NAMES[item.day]} became a rest day.`],
  };
}
