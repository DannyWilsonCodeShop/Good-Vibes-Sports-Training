/**
 * Scheduled fitness tests that are due or coming up (Requirement 7.8). Pure: dates are YYYY-MM-DD local strings.
 */
import { dateOf } from './adapt';
import { addDays } from './program';
import type { FitnessTestRecord, PlannedWorkout, Program, ProgramWeek } from './types';

export type ScheduledKind = Exclude<FitnessTestRecord['kind'], 'practice'>;

export interface DueTest {
  week: ProgramWeek;
  item: PlannedWorkout;
  kind: ScheduledKind;
  date: string;
  /** True when the scheduled day has passed. */
  late: boolean;
}

export function testKindOf(item: PlannedWorkout): ScheduledKind {
  return item.variant === 'mid' || item.variant === 'post' ? item.variant : 'pre';
}

function scheduled(program: Program, weeks: ProgramWeek[]): DueTest[] {
  const out: DueTest[] = [];
  for (const week of weeks) {
    if (week.programId !== program.id) continue;
    for (const item of week.items) {
      if (item.kind === 'test' && !item.done) out.push({ week, item, kind: testKindOf(item), date: dateOf(week.weekStart, item.day), late: false });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The earliest undone scheduled test on or before `today` (the banner on Today). Null when none or not active. */
export function dueTest(program: Program | undefined, weeks: ProgramWeek[], today: string): DueTest | null {
  if (!program || program.status !== 'active') return null;
  const t = scheduled(program, weeks).find((x) => x.date <= today);
  return t ? { ...t, late: t.date < today } : null;
}

export interface TestReminder {
  /** Local time as YYYY-MM-DD and hour. */
  date: string;
  hour: number;
  kind: ScheduledKind;
  when: 'eve' | 'day';
  testDate: string;
}

/** 8:00 the day before and the day of each undone scheduled test that is still ahead of `now`. */
export function testReminders(program: Program | undefined, weeks: ProgramWeek[], now: Date): TestReminder[] {
  if (!program || program.status !== 'active') return [];
  const out: TestReminder[] = [];
  for (const t of scheduled(program, weeks)) {
    for (const [when, date] of [
      ['eve', addDays(t.date, -1)],
      ['day', t.date],
    ] as const) {
      const [y, m, d] = date.split('-').map(Number);
      if (new Date(y, m - 1, d, 8, 0, 0).getTime() > now.getTime()) out.push({ date, hour: 8, kind: t.kind, when, testDate: t.date });
    }
  }
  return out;
}
