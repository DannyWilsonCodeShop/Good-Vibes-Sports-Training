import { describe, expect, it } from 'vitest';
import type { Session, TrainingType } from '../types';
import {
  adjustProgram,
  dateOf,
  dayIndex,
  markCheckInDone,
  markDone,
  markTestDone,
  moveItem,
  nextItem,
  todayItem,
  weekFor,
  weekProgress,
} from './adapt';
import { defaultProfile, type CoachProfile, type PlannedWorkout, type Program, type ProgramWeek } from './types';

const WS = '2025-01-06'; // Monday
const MON = '2025-01-06';
const TUE = '2025-01-07';
const WED = '2025-01-08';
const THU = '2025-01-09';
const SUN = '2025-01-12';

function wk(items: PlannedWorkout[], weekStart = WS): ProgramWeek {
  return { programId: 'p', n: 1, weekStart, phase: 'build', focus: '', items, notes: [] };
}
function w(id: string, day: number, type: PlanType, intensity: PlannedWorkout['intensity']): PlannedWorkout {
  return { id, day: day as PlannedWorkout['day'], kind: 'workout', type, intensity, minutes: 30 };
}
type PlanType = TrainingType;
const strength = (id: string, day: number) => w(id, day, 'strength', 'hard');
const cali = (id: string, day: number) => w(id, day, 'calisthenics', 'moderate');
const yoga = (id: string, day: number) => w(id, day, 'yoga', 'easy');
const test = (id: string, day: number): PlannedWorkout => ({ id, day: day as PlannedWorkout['day'], kind: 'test', intensity: 'hard', minutes: 30, variant: 'pre' });
const checkin = (id: string, day: number): PlannedWorkout => ({ id, day: day as PlannedWorkout['day'], kind: 'checkin', intensity: 'easy', minutes: 5 });

function sess(id: string, type: TrainingType, date: string, extra: Partial<Session> = {}): Session {
  return { id, type, title: id, startedAt: `${date}T10:00:00`, finishedAt: `${date}T11:00:00`, items: [], ...extra } as Session;
}
const program: Program = {
  id: 'p',
  weeks: 12,
  startDate: WS,
  firstWeekStart: WS,
  status: 'active',
  testChoice: 'week1',
  createdAt: WS,
};
const profile: CoachProfile = { ...defaultProfile(3), perWeek: 3 };
const item = (week: ProgramWeek, id: string) => week.items.find((i) => i.id === id);

describe('dates', () => {
  it('dateOf, dayIndex and weekFor', () => {
    expect(dateOf(WS, 0)).toBe(MON);
    expect(dateOf(WS, 6)).toBe(SUN);
    expect(dayIndex(WS, WED)).toBe(2);
    expect(dayIndex(WS, '2025-01-05')).toBe(-1);
    const a = wk([]);
    const b = wk([], '2025-01-13');
    expect(weekFor([a, b], '2025-01-14')).toBe(b);
    expect(weekFor([a, b], '2025-02-01')).toBeUndefined();
  });
});

describe('markDone', () => {
  const base = wk([strength('s', 0), cali('c', 2), yoga('y', 4)]);
  it('marks the same-type item on the day', () => {
    const r = markDone(base, sess('x1', 'strength', MON));
    expect(item(r, 's')?.done).toBe('x1');
    expect(item(base, 's')?.done).toBeUndefined();
  });
  it('marks the closest earlier missed item of the same type', () => {
    const wk2 = wk([strength('s1', 0), strength('s2', 1), cali('c', 3)]);
    const r = markDone(wk2, sess('x', 'strength', WED));
    expect(item(r, 's2')?.done).toBe('x');
    expect(item(r, 's1')?.done).toBeUndefined();
  });
  it('ignores other types, later days, and dates outside the week', () => {
    expect(markDone(base, sess('x', 'run', MON))).toBe(base);
    expect(markDone(base, sess('x', 'strength', '2025-01-05'))).toBe(base);
    expect(markDone(base, sess('x', 'strength', '2025-01-13'))).toBe(base);
    expect(markDone(base, sess('x', 'yoga', TUE))).toBe(base);
  });
  it('open play counts as hoops and unfinished sessions do nothing', () => {
    const h = wk([w('h', 1, 'hoops', 'hard')]);
    expect(item(markDone(h, sess('x', 'hoops', TUE, { mode: 'openplay' })), 'h')?.done).toBe('x');
    expect(markDone(h, { ...sess('x', 'hoops', TUE), finishedAt: undefined })).toBe(h);
  });
  it('never marks tests or check-ins', () => {
    const t = wk([test('t', 0), checkin('k', 0)]);
    expect(markDone(t, sess('x', 'strength', MON))).toBe(t);
  });
  it('markTestDone and markCheckInDone', () => {
    const t = wk([test('t', 1), checkin('k', 0)]);
    const rec = { id: 'r1', date: TUE, kind: 'pre' as const, raw: { pushups: 1, situps: 1, runSeconds: 1 }, scoring: null, points: null };
    expect(item(markTestDone(t, rec), 't')?.done).toBe('r1');
    expect(markTestDone(t, { ...rec, kind: 'practice' })).toBe(t);
    expect(markTestDone(t, { ...rec, date: MON })).toBe(t);
    const ci = { weekStart: WS, kind: 'start' as const, photoIds: [], doneAt: `${TUE}T10:00:00` };
    expect(item(markCheckInDone(t, ci), 'k')?.done).toBeTruthy();
    expect(markCheckInDone(t, { ...ci, weekStart: '2025-01-13' })).toBe(t);
  });
});

describe('todayItem / nextItem', () => {
  const week = wk([cali('c', 2), checkin('k', 2), test('t', 2), yoga('y', 4)]);
  it('prefers test, then check-in, then workout', () => {
    expect(todayItem(program, [week], [], WED)?.item.id).toBe('t');
    const d1 = markTestDone(week, { id: 'r', date: WED, kind: 'pre', raw: { pushups: 1, situps: 1, runSeconds: 1 }, scoring: null, points: null });
    expect(todayItem(program, [d1], [], WED)?.item.id).toBe('k');
    const d2 = markCheckInDone(d1, { weekStart: WS, kind: 'weekly', photoIds: [], doneAt: `${WED}T09:00:00` });
    expect(todayItem(program, [d2], [], WED)?.item.id).toBe('c');
  });
  it('is null when done, with nothing scheduled, outside the program, or not active', () => {
    expect(todayItem(program, [week], [], TUE)).toBeNull();
    expect(todayItem(program, [week], [], '2025-02-01')).toBeNull();
    expect(todayItem({ ...program, status: 'paused' }, [week], [], WED)).toBeNull();
    const only = wk([cali('c', 2)]);
    expect(todayItem(program, [only], [sess('x', 'calisthenics', WED)], WED)).toBeNull();
  });
  it('nextItem finds the next undone item on or after today', () => {
    expect(nextItem(program, [week], THU)?.item.id).toBe('y');
    expect(nextItem(program, [week], '2025-01-11')).toBeNull();
    expect(nextItem(program, [week], TUE)?.date).toBe(WED);
  });
});

describe('adjustProgram', () => {
  it('moves a missed workout to the first valid day from today', () => {
    const week = wk([strength('s', 0), cali('c', 2), yoga('y', 4)]);
    const r = adjustProgram(program, [week], profile, [], TUE);
    const out = item(r.weeks[0], 's');
    expect(out?.day).toBe(1);
    expect(out?.moved).toBe(true);
    expect(r.changes).toEqual(['Moved Strength from Monday to Tuesday.']);
    expect(week.items[0].day).toBe(0);
  });
  it('respects spacing and never uses past days', () => {
    const week = wk([strength('s', 0), strength('s2', 2), yoga('y', 4)]);
    const r = adjustProgram(program, [week], profile, [], TUE);
    expect(item(r.weeks[0], 's')?.day).toBe(5);
    expect(r.changes[0]).toBe('Moved Strength from Monday to Saturday.');
  });
  it('only uses the days the person has', () => {
    const week = wk([cali('c', 0), yoga('y', 4)]);
    const r = adjustProgram(program, [week], { ...profile, days: [0, 3, 4] }, [], TUE);
    expect(item(r.weeks[0], 'c')?.day).toBe(3);
  });
  it('drops a workout when the weekly goal is already met', () => {
    const week = wk([strength('s', 0), cali('c', 2), yoga('y', 4)]);
    const r = adjustProgram(program, [week], profile, [sess('x', 'run', MON)], TUE);
    expect(item(r.weeks[0], 's')).toBeUndefined();
    expect(r.changes[0]).toMatch(/^Dropped Strength/);
  });
  it('drops a workout when no day is left', () => {
    const week = wk([strength('s', 0)]);
    const r = adjustProgram(program, [week], { ...profile, days: [0, 1] }, [], WED);
    expect(r.weeks[0].items).toHaveLength(0);
    expect(r.changes).toEqual(['Dropped Strength (no day left this week).']);
  });
  it('moves a missed test and swaps a hard workout out of the way', () => {
    const week = wk([test('t', 0), strength('s', 1), cali('c', 2)]);
    const r = adjustProgram(program, [week], profile, [], TUE);
    expect(item(r.weeks[0], 't')?.day).toBe(1);
    expect(item(r.weeks[0], 's')?.day).toBe(3);
    expect(item(r.weeks[0], 'c')?.day).toBe(2);
    const free = adjustProgram(program, [wk([test('t', 0), cali('c', 3)])], profile, [], TUE);
    expect(item(free.weeks[0], 't')?.day).toBe(1);
    expect(free.changes).toEqual(['Moved Physical Fitness Test from Monday to Tuesday.']);
  });
  it('drops a moderate workout on today to make room for a missed test', () => {
    const p: CoachProfile = { ...defaultProfile(1), perWeek: 1, days: [3, 6] };
    const week = wk([checkin('k', 3), test('t', 3), cali('c', 6)]);
    const r = adjustProgram(program, [week], p, [], SUN);
    expect(item(r.weeks[0], 't')?.day).toBe(6);
    expect(item(r.weeks[0], 'c')).toBeUndefined();
    expect(item(r.weeks[0], 'k')?.day).toBe(3);
    expect(r.changes.join(' ')).toContain('Dropped Calisthenics on Sunday to make room for your Physical Fitness Test.');
  });
  it('never drops a test', () => {
    const week = wk([test('t', 0), strength('s', 6)]);
    const r = adjustProgram(program, [week], profile, [], SUN);
    expect(item(r.weeks[0], 't')).toBeDefined();
  });
  it('carries a missed test to next week when a finished workout blocks the last day, moving the workout there', () => {
    const p: CoachProfile = { ...profile, days: [0, 1, 2, 3, 4, 5, 6] };
    const cur = wk([test('t', 0), cali('c', 6)]);
    const nextWs = '2025-01-13';
    const next = wk([strength('s', 0), yoga('y', 3)], nextWs);
    const r = adjustProgram(program, [cur, next], p, [sess('x', 'calisthenics', SUN)], SUN);
    expect(item(r.weeks[0], 't')).toBeUndefined();
    expect(item(r.weeks[0], 'c')?.done).toBe('x');
    const t = item(r.weeks[1], 't');
    expect(t).toMatchObject({ day: 0, kind: 'test', variant: 'pre', moved: true });
    expect(item(r.weeks[1], 's')).toMatchObject({ day: 1, moved: true });
    expect(item(r.weeks[1], 'y')?.day).toBe(3);
    expect(r.changes).toEqual(['Moved Physical Fitness Test to Monday, 2025-01-13 (next week). Moved Strength to Tuesday.']);
    expect(next.items).toHaveLength(2);
  });
  it('carries a missed test to next week and drops the workout there when no day is free', () => {
    const p: CoachProfile = { ...profile, days: [0, 1, 2, 3, 4, 5, 6] };
    const cur = wk([test('t', 0), cali('c', 6)]);
    const next = wk([0, 1, 2, 3, 4, 5, 6].map((d) => (d % 2 ? yoga(`n${d}`, d) : cali(`n${d}`, d))), '2025-01-13');
    const r = adjustProgram(program, [cur, next], p, [sess('x', 'calisthenics', SUN)], SUN);
    expect(item(r.weeks[1], 't')?.day).toBe(0);
    expect(item(r.weeks[1], 'n0')).toBeUndefined();
    expect(r.weeks[1].items).toHaveLength(7);
    expect(r.changes).toEqual(['Moved Physical Fitness Test to Monday, 2025-01-13 (next week). Dropped Calisthenics on Monday to make room.']);
  });
  it('puts the test on today in the last week, next to the finished workout', () => {
    const cur = wk([test('t', 0), cali('c', 6)]);
    const r = adjustProgram(program, [cur], profile, [sess('x', 'calisthenics', SUN)], SUN);
    expect(item(r.weeks[0], 't')).toMatchObject({ day: 6, moved: true });
    expect(item(r.weeks[0], 'c')).toMatchObject({ day: 6, done: 'x' });
    expect(r.changes).toEqual(["Your Physical Fitness Test is due; take it when you're ready."]);
  });
  it('never leaves a missed test in the past', () => {
    const cur = wk([test('t', 0), strength('s', 6)]);
    const r = adjustProgram(program, [cur], profile, [sess('x', 'strength', SUN)], SUN);
    expect(item(r.weeks[0], 't')?.day).toBe(6);
    expect(r.changes.join(' ')).not.toContain('still waiting');
  });
  it('leaves everything alone when adjusting is off, and ignores other weeks', () => {
    const week = wk([strength('s', 0)]);
    const off = adjustProgram(program, [week], { ...profile, adjust: false }, [], TUE);
    expect(off.weeks[0]).toBe(week);
    expect(off.changes).toEqual([]);
    const prev = wk([strength('s', 0)], '2024-12-30');
    const r = adjustProgram(program, [prev, wk([cali('c', 3)])], profile, [], TUE);
    expect(r.weeks[0]).toBe(prev);
    expect(r.changes).toEqual([]);
  });
  it('with adjusting off, moves a missed test but leaves workouts untouched', () => {
    const off = { ...profile, adjust: false };
    const week = wk([test('t', 0), strength('s', 0), cali('c', 3)]);
    const r = adjustProgram(program, [week], off, [], TUE);
    expect(item(r.weeks[0], 't')?.day).toBeGreaterThanOrEqual(1);
    expect(item(r.weeks[0], 't')?.moved).toBe(true);
    expect(item(r.weeks[0], 's')).toEqual(item(week, 's'));
    expect(item(r.weeks[0], 'c')).toEqual(item(week, 'c'));
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0]).toMatch(/^Moved Physical Fitness Test from Monday to /);
    const last = adjustProgram(program, [wk([test('t', 0)])], off, [], SUN);
    expect(item(last.weeks[0], 't')?.day).toBe(6);
  });
  it('with adjusting off and no missed test, changes nothing', () => {
    const week = wk([strength('s', 0), cali('c', 3)]);
    const r = adjustProgram(program, [week], { ...profile, adjust: false }, [], TUE);
    expect(r.weeks[0]).toBe(week);
    expect(r.changes).toEqual([]);
  });
  it('does not touch finished or future items', () => {
    const week = wk([strength('s', 0), cali('c', 3)]);
    const r = adjustProgram(program, [week], profile, [sess('x', 'strength', MON)], TUE);
    expect(r.changes).toEqual([]);
  });
});

describe('weekProgress', () => {
  it('counts planned, done, missed and extra', () => {
    let week = wk([strength('s', 0), cali('c', 1), yoga('y', 2), test('t', 3)]);
    const s1 = sess('s1', 'strength', MON);
    const s2 = sess('s2', 'run', TUE);
    week = markDone(week, s1);
    expect(weekProgress(week, [s1, s2], THU)).toEqual({ planned: 3, done: 1, missed: 2, extra: 1 });
    expect(weekProgress(week, [s1, s2], MON)).toEqual({ planned: 3, done: 1, missed: 0, extra: 1 });
  });
});

describe('moveItem', () => {
  const week = wk([strength('s', 0), cali('c', 2), test('t', 4)]);
  it('moves to a valid day', () => {
    const r = moveItem(week, 'c', 3, profile);
    expect(r.ok).toBe(true);
    if (r.ok) expect(item(r.week, 'c')).toMatchObject({ day: 3, moved: true });
  });
  it('rejects broken rules, occupied days and tests', () => {
    expect(moveItem(week, 'c', 0, profile)).toMatchObject({ ok: false });
    expect(moveItem(week, 't', 5, profile)).toMatchObject({ ok: false, rule: 'Physical Fitness Tests cannot be moved' });
    expect(moveItem(week, 's', 3, profile)).toMatchObject({ ok: false });
  });
});
