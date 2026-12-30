import { describe, expect, it } from 'vitest';
import type { Session, TrainingType } from '../types';
import { createDailyOnce, dailyPass, dayPlan, isNewDay, showsToday, TODAY_FLAG_KEY, todayView, upcomingLine, wheelIndexFor } from './today';
import { defaultProfile, type PlannedWorkout, type Program, type ProgramWeek } from './types';

const MON = '2025-01-06';
const TUE = '2025-01-07';
const WED = '2025-01-08';
const program: Program = { id: 'p', weeks: 12, startDate: '2025-01-01', firstWeekStart: MON, status: 'active', testChoice: 'before', createdAt: '2025-01-01T00:00:00Z' };
const w = (id: string, day: number, type: TrainingType): PlannedWorkout => ({ id, day: day as PlannedWorkout['day'], kind: 'workout', type, intensity: 'moderate', minutes: 40 });
const checkin = (day: number): PlannedWorkout => ({ id: 'ck', day: day as PlannedWorkout['day'], kind: 'checkin', intensity: 'easy', minutes: 5 });
const test = (day: number): PlannedWorkout => ({ id: 'tt', day: day as PlannedWorkout['day'], kind: 'test', intensity: 'hard', minutes: 30, variant: 'pre' });
const week = (items: PlannedWorkout[], n = 1, weekStart = MON): ProgramWeek => ({ programId: 'p', n, weekStart, phase: 'foundation', focus: '', items, notes: [] });
const sess = (id: string, type: TrainingType, date: string): Session => ({ id, type, title: id, startedAt: `${date}T10:00:00`, finishedAt: `${date}T11:00:00`, items: [] }) as Session;
const profile = { ...defaultProfile(3), days: [0, 1, 2, 3, 4, 5, 6] as never };

describe('dayPlan and todayView', () => {
  it('leads with a due test, then a due check-in, then the workout', () => {
    const ws = [week([test(1), checkin(1), w('a', 1, 'strength')])];
    const v = todayView(dayPlan(program, ws, [], [], [], TUE)!);
    expect(v.kind).toBe('test');
    const noTest = [week([checkin(1), w('a', 1, 'strength')])];
    expect(todayView(dayPlan(program, noTest, [], [], [], TUE)!).kind).toBe('checkin');
    const onlyWorkout = [week([w('a', 1, 'strength')])];
    const view = todayView(dayPlan(program, onlyWorkout, [], [], [], TUE)!);
    expect(view.kind === 'workout' && view.item.type).toBe('strength');
  });

  it('says rest when nothing is planned and skips Today when the workout is done', () => {
    const ws = [week([w('a', 1, 'strength'), w('b', 3, 'run')])];
    const rest = todayView(dayPlan(program, ws, [], [], [], WED)!);
    expect(rest.kind).toBe('rest');
    expect(showsToday(rest)).toBe(true);
    const done = todayView(dayPlan(program, ws, [sess('s1', 'strength', TUE)], [], [], TUE)!);
    expect(done.kind).toBe('done');
    expect(showsToday(done)).toBe(false);
  });

  it('offers tomorrow after today is done, and counts an unplanned session toward nothing', () => {
    const ws = [week([w('a', 1, 'strength'), w('b', 2, 'run')])];
    const plan = dayPlan(program, ws, [sess('s1', 'strength', TUE)], [], [], TUE)!;
    expect(upcomingLine(plan.upcoming, TUE, () => 'x')).toBe('Tomorrow: Run');
    const unplanned = dayPlan(program, ws, [sess('s2', 'yoga', TUE)], [], [], TUE)!;
    expect(unplanned.workout?.type).toBe('strength');
  });

  it('is null without an active program and has no Today outside the program', () => {
    expect(dayPlan(undefined, [], [], [], [], TUE)).toBeNull();
    expect(dayPlan({ ...program, status: 'paused' }, [week([])], [], [], [], TUE)).toBeNull();
    const outside = todayView(dayPlan(program, [week([w('a', 1, 'strength')])], [], [], [], '2025-03-01')!);
    expect(showsToday(outside)).toBe(false);
  });

  it('ignores a check-in that is not yet due and a test dated later', () => {
    const ws = [week([checkin(3), test(3), w('a', 1, 'strength')])];
    const v = todayView(dayPlan(program, ws, [], [], [], TUE)!);
    expect(v.kind).toBe('workout');
  });
});

describe('once per day', () => {
  it('shows Today only when the stored flag is not today', () => {
    expect(isNewDay(null, TUE)).toBe(true);
    expect(isNewDay(MON, TUE)).toBe(true);
    expect(isNewDay(TUE, TUE)).toBe(false);
    expect(TODAY_FLAG_KEY('abc')).toBe('gv.abc.today');
  });

  it('createDailyOnce fires once per date', () => {
    const once = createDailyOnce();
    expect([once(TUE), once(TUE), once(WED), once(WED), once(TUE)]).toEqual([true, false, true, false, true]);
  });

  it('finds the wheel index for a type', () => {
    const order: TrainingType[] = ['strength', 'jump', 'calisthenics', 'yoga', 'hoops', 'run'];
    expect(wheelIndexFor('run', order)).toBe(5);
    expect(wheelIndexFor('yoga', order)).toBe(3);
    expect(wheelIndexFor(undefined, order)).toBe(0);
  });
});

describe('dailyPass', () => {
  it('moves a missed workout, and does nothing more on the second run', () => {
    const ws = [week([w('a', 0, 'strength'), w('b', 2, 'run')])];
    const first = dailyPass(program, ws, profile, [], [], [], TUE);
    expect(first.changes.join(' ')).toMatch(/Moved Strength/);
    expect(first.changed).toHaveLength(1);
    const again = dailyPass(program, first.changed, profile, [], [], [], TUE);
    expect(again.changes).toEqual([]);
    expect(again.changed).toEqual([]);
  });

  it('marks a finished planned workout done and leaves an unplanned one alone', () => {
    const ws = [week([w('a', 1, 'strength')])];
    const marked = dailyPass(program, ws, profile, [sess('s1', 'strength', TUE)], [], [], TUE);
    expect(marked.changed[0].items[0].done).toBe('s1');
    const other = dailyPass(program, ws, profile, [sess('s2', 'run', TUE)], [], [], TUE);
    expect(other.changed).toEqual([]);
  });

  it('changes nothing when adjusting is off except marking done', () => {
    const ws = [week([w('a', 0, 'strength')])];
    const r = dailyPass(program, ws, { ...profile, adjust: false }, [], [], [], TUE);
    expect(r).toEqual({ changed: [], changes: [] });
  });
});
