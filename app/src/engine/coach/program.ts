/**
 * Program builder (Requirement 4). Pure and deterministic: no clock, no randomness.
 * Dates are YYYY-MM-DD strings in local time.
 *
 * Week numbering: weeks are numbered 1..weeks. With testChoice 'before' the returned list also starts with a
 * "week 0" (n = 0) that holds only the pre-test and the start check-in, so the list has weeks + 1 entries.
 */
import type { Session } from '../types';
import { weekStart as mondayOf } from '../weekly';
import { planWeek } from './rules';
import {
  checkInSk,
  type CheckInRecord,
  type CoachProfile,
  type FitnessTestRecord,
  type Phase,
  type PlannedWorkout,
  type PlanType,
  type Program,
  type ProgramWeek,
  type Weekday,
} from './types';

// ---------------------------------------------------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------------------------------------------------

function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}
/** Whole days from a to b (local calendar days, DST safe). */
function daysBetween(a: string, b: string): number {
  const da = parseDate(a);
  const db = parseDate(b);
  return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
}
/** 0 = Monday. */
function weekdayOf(s: string): Weekday {
  return ((parseDate(s).getDay() + 6) % 7) as Weekday;
}
/** Monday of the week containing the date. */
function mondayOfDate(s: string): string {
  return fmtDate(mondayOf(parseDate(s)));
}

function availableDays(profile: CoachProfile): Weekday[] {
  const d = [...new Set(profile.days)].sort((a, b) => a - b) as Weekday[];
  return d.length ? d : [0, 1, 2, 3, 4, 5, 6];
}

// ---------------------------------------------------------------------------------------------------------------------
// Phases and focus lines
// ---------------------------------------------------------------------------------------------------------------------

/** Lifting "Starting out" or "Getting back into it" with a strength or muscle goal: one more Foundation week (Requirement 20.6). */
export function extraFoundationWeek(profile: CoachProfile): boolean {
  const l = profile.level?.lifting;
  return (l === 'new' || l === 'some') && (profile.goals.includes('strength') || profile.goals.includes('muscle'));
}

export function phaseFor(weekN: number, totalWeeks: 12 | 26, extraFoundation = false): Phase {
  const x = extraFoundation ? 1 : 0;
  const b = totalWeeks === 12 ? { f: 4 + x, b: 8, p: 10, t: 11 } : { f: 8 + x, b: 17, p: 24, t: 25 };
  if (weekN <= b.f) return 'foundation';
  if (weekN <= b.b) return 'build';
  if (weekN <= b.p) return 'peak';
  if (weekN <= b.t) return 'taper';
  return 'test';
}

const FOCUS: Record<Phase, string> = {
  foundation: 'Learn the movements and build a routine.',
  build: 'Add strength days and one faster run.',
  peak: 'Lean into your goals.',
  taper: 'A lighter week before your test.',
  test: 'Physical Fitness Test week: compare with your start.',
};
const PEAK_CLAUSE: Record<string, string> = {
  strength: 'Strength comes first.',
  muscle: 'Strength comes first.',
  run: 'Running comes first.',
  sport: 'Sport skills come first.',
  mobility: 'Mobility comes first.',
};

export function focusLine(phase: Phase, goals: readonly string[]): string {
  const base = FOCUS[phase];
  if (phase !== 'peak') return base;
  const g = goals.find((x) => PEAK_CLAUSE[x]);
  return g ? `${base} ${PEAK_CLAUSE[g]}` : base;
}

const REPS: Partial<Record<Phase, number>> = { foundation: 5, build: 8, peak: 10 };

// ---------------------------------------------------------------------------------------------------------------------
// Week building
// ---------------------------------------------------------------------------------------------------------------------

function checkinItem(programId: string, n: number, day: Weekday): PlannedWorkout {
  return { id: `${programId}-w${n}-checkin`, day, kind: 'checkin', intensity: 'easy', minutes: 5 };
}
function testItem(programId: string, n: number, day: Weekday, variant: 'pre' | 'mid' | 'post'): PlannedWorkout {
  return { id: `${programId}-w${n}-${variant}`, day, kind: 'test', intensity: 'hard', minutes: 30, variant };
}

/** Replace hard workouts on the given days with a gentler type (or drop them when nothing else is allowed). */
function soften(week: ProgramWeek, days: readonly number[], profile: CoachProfile): ProgramWeek {
  const hard = week.items.filter((i) => i.kind === 'workout' && i.intensity === 'hard' && days.includes(i.day));
  if (hard.length === 0) return week;
  const allowed = new Set<PlanType>(
    (['calisthenics', 'yoga', 'run'] as PlanType[]).filter((t) => {
      if (profile.avoid.includes(t)) return false;
      if (t === 'yoga') return !profile.skip.includes('floor') && profile.equipment.mat;
      if (t === 'run') return !profile.skip.includes('running') && profile.equipment.route;
      return true;
    }),
  );
  const repl = (['calisthenics', 'yoga', 'run'] as PlanType[]).find((t) => allowed.has(t));
  const items: PlannedWorkout[] = [];
  for (const it of week.items) {
    if (!hard.includes(it)) {
      items.push(it);
      continue;
    }
    if (!repl) continue;
    items.push({
      id: `${week.weekStart}-${it.day}-${repl}`,
      day: it.day,
      kind: 'workout',
      type: repl,
      intensity: 'moderate',
      minutes: Math.min(it.minutes, 45),
    });
  }
  const notes = repl ? week.notes : [...week.notes, 'A hard workout was dropped to keep the last two days light.'];
  return { ...week, items, notes };
}

interface BuildWeekArgs {
  programId: string;
  n: number;
  weekStart: string;
  phase: Phase;
  fixed: PlannedWorkout[];
  /** 1-based week within its phase. */
  phaseWeek: number;
  /** The next week has a test on Monday: keep this week's Sunday light. */
  softSunday: boolean;
}

function buildWeek(profile: CoachProfile, history: Session[], a: BuildWeekArgs): ProgramWeek {
  const taper = a.phase === 'taper';
  let week = planWeek(profile, history, a.weekStart, {
    phase: a.phase,
    taper,
    programId: a.programId,
    n: a.n,
    fixed: a.fixed,
    phaseWeek: a.phaseWeek,
  });
  const light: number[] = [];
  if (taper) light.push(5, 6);
  if (a.softSunday) light.push(6);
  if (light.length) week = soften(week, light, profile);
  const notes = week.notes.slice();
  const reps = REPS[a.phase];
  if (reps && week.items.some((i) => i.kind === 'workout' && i.type === 'calisthenics')) {
    notes.push(`Calisthenics: aim for ${reps} reps`);
  }
  return { ...week, phase: a.phase, focus: focusLine(a.phase, profile.goals), notes };
}

export function buildProgram(
  profile: CoachProfile,
  history: Session[],
  startDate: string,
  weeks: 12 | 26,
  testChoice: 'before' | 'week1',
  id: string,
): { program: Program; weeks: ProgramWeek[] } {
  const days = availableDays(profile);
  const firstDay = days[0];
  const lastDay = days[days.length - 1];

  let preDate: string | null = null;
  let firstWeekStart: string;
  if (testChoice === 'before') {
    // First available day on or after the start date.
    let d = startDate;
    while (!days.includes(weekdayOf(d))) d = addDays(d, 1);
    preDate = d;
    firstWeekStart = addDays(mondayOfDate(d), 7);
  } else {
    const m = mondayOfDate(startDate);
    firstWeekStart = m === startDate ? m : addDays(m, 7);
  }

  const fixedFor = (n: number): PlannedWorkout[] => {
    const out: PlannedWorkout[] = [];
    if (n === 0) {
      const day = weekdayOf(preDate as string);
      return [testItem(id, 0, day, 'pre'), checkinItem(id, 0, day)];
    }
    out.push(checkinItem(id, n, firstDay));
    if (n === 1 && testChoice === 'week1') out.push(testItem(id, n, firstDay, 'pre'));
    if (weeks === 26 && n === 13) out.push(testItem(id, n, firstDay, 'mid'));
    if (n === weeks) out.push(testItem(id, n, lastDay, 'post'));
    return out;
  };
  const hasMondayTest = (n: number): boolean => n >= 0 && n <= weeks && fixedFor(n).some((f) => f.kind === 'test' && f.day === 0);

  const extra = extraFoundationWeek(profile);
  const phaseWeekOf = (n: number): number => {
    const ph = phaseFor(n, weeks, extra);
    let k = n;
    while (k > 1 && phaseFor(k - 1, weeks, extra) === ph) k--;
    return n - k + 1;
  };

  const out: ProgramWeek[] = [];
  const start = testChoice === 'before' ? 0 : 1;
  for (let n = start; n <= weeks; n++) {
    const ws = addDays(firstWeekStart, 7 * (n - 1));
    if (n === 0) {
      out.push({
        programId: id,
        n: 0,
        weekStart: ws,
        phase: 'foundation',
        focus: 'Take your Pre-test · Physical Fitness Test.',
        items: fixedFor(0),
        notes: [],
      });
      continue;
    }
    out.push(
      buildWeek(profile, history, {
        programId: id,
        n,
        weekStart: ws,
        phase: phaseFor(n, weeks, extra),
        phaseWeek: phaseWeekOf(n),
        fixed: fixedFor(n),
        softSunday: n >= 1 && hasMondayTest(n + 1) && !(n + 1 > weeks),
      }),
    );
  }

  const program: Program = {
    id,
    weeks,
    startDate,
    firstWeekStart,
    status: 'active',
    testChoice,
    createdAt: `${startDate}T00:00:00`,
  };
  return { program, weeks: out };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pause / resume / rebuild
// ---------------------------------------------------------------------------------------------------------------------

export function pauseProgram(program: Program, _weeks: ProgramWeek[], today: string): Program {
  return { ...program, status: 'paused', pausedAt: today };
}

function rebuildWeek(
  profile: CoachProfile,
  history: Session[],
  program: Program,
  w: ProgramWeek,
  next: ProgramWeek | undefined,
  newStart: string,
  all: ProgramWeek[],
): ProgramWeek {
  if (w.n === 0) return { ...w, weekStart: newStart };
  return buildWeek(profile, history, {
    programId: program.id,
    n: w.n,
    weekStart: newStart,
    phase: w.phase,
    phaseWeek: all.filter((x) => x.n >= 1 && x.n <= w.n && x.phase === w.phase).length,
    fixed: w.items.filter((i) => i.kind === 'test' || i.kind === 'checkin').map((i) => ({ ...i })),
    softSunday: !!next && next.items.some((i) => i.kind === 'test' && i.day === 0),
  });
}

export function resumeProgram(
  program: Program,
  weeks: ProgramWeek[],
  profile: CoachProfile,
  history: Session[],
  today: string,
): { program: Program; weeks: ProgramWeek[] } {
  const pausedAt = program.pausedAt ?? today;
  const shift = Math.max(0, Math.ceil(daysBetween(pausedAt, today) / 7));
  const pausedMonday = mondayOfDate(pausedAt);
  const sorted = weeks.slice().sort((a, b) => a.n - b.n);
  // Shifted copies first so each week sees the next week's (shifted) tests.
  const moved = sorted.map((w) => (w.weekStart > pausedMonday ? { ...w, weekStart: addDays(w.weekStart, 7 * shift) } : w));
  const result = sorted.map((orig, i) =>
    orig.weekStart > pausedMonday && shift > 0 ? rebuildWeek(profile, history, program, moved[i], moved[i + 1], moved[i].weekStart, moved) : orig,
  );
  const shiftedProgram: Program = { ...program, status: 'active' };
  delete shiftedProgram.pausedAt;
  if (shift > 0 && program.firstWeekStart > pausedMonday) {
    shiftedProgram.firstWeekStart = addDays(program.firstWeekStart, 7 * shift);
    if (program.startDate > pausedMonday) shiftedProgram.startDate = addDays(program.startDate, 7 * shift);
  }
  return { program: shiftedProgram, weeks: result };
}

/** Rebuild only the weeks that start after `today`. Earlier and current weeks stay as they are. */
export function rebuildFuture(
  program: Program,
  weeks: ProgramWeek[],
  profile: CoachProfile,
  history: Session[],
  today: string,
): ProgramWeek[] {
  const sorted = weeks.slice().sort((a, b) => a.n - b.n);
  return sorted.map((w, i) =>
    w.weekStart > today && w.n > 0 ? rebuildWeek(profile, history, program, w, sorted[i + 1], w.weekStart, sorted) : w,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------------------------------------------------

export interface ProgramSummary {
  perWeek: { n: number; planned: number; finished: number }[];
  planned: number;
  finished: number;
  /** Finished sessions dated inside the program's weeks. */
  sessionsInProgram: number;
  preTestId?: string;
  midTestId?: string;
  postTestId?: string;
  /** `CHECKIN#<weekStart>` keys. */
  startCheckInId?: string;
  endCheckInId?: string;
}

export function programSummary(
  program: Program,
  weeks: ProgramWeek[],
  sessions: Session[],
  tests: FitnessTestRecord[],
  checkIns: CheckInRecord[],
): ProgramSummary {
  const sorted = weeks.slice().sort((a, b) => a.n - b.n);
  const perWeek = sorted.map((w) => {
    const wk = w.items.filter((i) => i.kind === 'workout');
    return { n: w.n, planned: wk.length, finished: wk.filter((i) => !!i.done).length };
  });
  const planned = perWeek.reduce((s, w) => s + w.planned, 0);
  const finished = perWeek.reduce((s, w) => s + w.finished, 0);

  let sessionsInProgram = 0;
  if (sorted.length) {
    const from = sorted[0].weekStart;
    const to = addDays(sorted[sorted.length - 1].weekStart, 6);
    for (const s of sessions) {
      if (!s.finishedAt) continue;
      const d = s.finishedAt.slice(0, 10);
      if (d >= from && d <= to) sessionsInProgram++;
    }
  }

  const testOf = (kind: 'pre' | 'mid' | 'post') =>
    tests
      .filter((t) => t.kind === kind && t.programId === program.id)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0]?.id;
  const ciOf = (kind: 'start' | 'end') => {
    const c = checkIns.find((x) => x.kind === kind && sorted.some((w) => w.weekStart === x.weekStart));
    return c ? checkInSk(c) : undefined;
  };

  return {
    perWeek,
    planned,
    finished,
    sessionsInProgram,
    preTestId: testOf('pre'),
    midTestId: testOf('mid'),
    postTestId: testOf('post'),
    startCheckInId: ciOf('start'),
    endCheckInId: ciOf('end'),
  };
}
