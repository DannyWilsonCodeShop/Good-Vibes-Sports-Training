import { describe, expect, it } from 'vitest';
import type { PlannedWorkout, Program, ProgramWeek, Weekday } from './coach/types';
import type { Session } from './types';
import { NO_PROGRAM_BODY, parseTime, reminderSummary, timeLabel, workoutReminders, type ReminderInput, type WorkoutReminderSettings } from './workoutReminders';

// 2026-01-05 is a Monday.
const MON = '2026-01-05';
const program: Program = { id: 'p1', weeks: 12, startDate: MON, firstWeekStart: MON, status: 'active', testChoice: 'week1', createdAt: '2026-01-01T00:00:00Z' };
const item = (id: string, day: Weekday, extra: Partial<PlannedWorkout> = {}): PlannedWorkout => ({ id, day, kind: 'workout', type: 'strength', intensity: 'moderate', minutes: 45, ...extra });
function week(n: number, weekStart: string, items: PlannedWorkout[]): ProgramWeek {
  return { programId: 'p1', n, weekStart, phase: 'build', focus: '', items, notes: [] };
}
const w1 = week(1, MON, [item('a', 0), item('b', 2, { type: 'yoga', variant: 'short', minutes: 20 }), item('c', 4, { type: 'run', minutes: 30 })]);
const w2 = week(2, '2026-01-12', [item('d', 1), item('e', 3), item('f', 6, { kind: 'checkin', type: undefined })]);
const on: WorkoutReminderSettings = { on: true, time: '07:00' };
const at = (d: string, h = 6, m = 0) => {
  const [y, mo, da] = d.split('-').map(Number);
  return new Date(y, mo - 1, da, h, m, 0);
};
function run(over: Partial<ReminderInput> = {}) {
  return workoutReminders({ program, weeks: [w1, w2], sessions: [], profileDays: [], settings: on, now: at(MON), ...over });
}
const dates = (r: { date: string }[]) => r.map((x) => x.date);

describe('workoutReminders', () => {
  it('lists the days with a planned workout in the next 14 days, one per day', () => {
    const r = run();
    expect(dates(r)).toEqual(['2026-01-05', '2026-01-07', '2026-01-09', '2026-01-13', '2026-01-15']);
    expect(new Set(dates(r)).size).toBe(r.length);
    expect(r[0]).toMatchObject({ title: 'Time to train', hour: 7, minute: 0, body: 'Today: Strength, up to 45 min', dayKey: '2026-01-05' });
    expect(r[1].body).toBe('Today: Yoga (short), up to 20 min');
  });
  it('limits the window to 14 days', () => {
    const w3 = week(3, '2026-01-19', [item('g', 0)]);
    expect(dates(run({ weeks: [w1, w2, w3] }))).not.toContain('2026-01-19');
  });
  it('skips today when the time has passed, keeps it when still ahead', () => {
    expect(dates(run({ now: at(MON, 7, 0) }))[0]).toBe('2026-01-07');
    expect(dates(run({ now: at(MON, 6, 59) }))[0]).toBe(MON);
  });
  it('names a fitness test and adds the check-in line', () => {
    const t = week(1, MON, [item('t', 0, { kind: 'test', type: undefined, variant: 'pre' }), item('ci', 0, { kind: 'checkin', type: undefined }), item('a', 0)]);
    expect(run({ weeks: [t] })[0].body).toBe('Today: Physical Fitness Test · Weekly check-in today');
  });
  it('adds the check-in line on a workout day', () => {
    const r = run({ weeks: [w1, w2], now: at('2026-01-12') });
    expect(dates(r)).not.toContain('2026-01-18');
    const w = week(1, MON, [item('a', 0), item('ci', 0, { kind: 'checkin', type: undefined })]);
    expect(run({ weeks: [w] })[0].body).toBe('Today: Strength, up to 45 min · Weekly check-in today');
  });
  it('sends nothing for a day whose workout is done', () => {
    const done = week(1, MON, [item('a', 0, { done: '2026-01-05' }), item('b', 2)]);
    expect(dates(run({ weeks: [done] }))).toEqual(['2026-01-07']);
  });
  it('treats a finished session of the same type as done today', () => {
    const s = { id: 's1', type: 'strength', startedAt: at(MON, 5).toISOString(), finishedAt: at(MON, 5, 30).toISOString() } as unknown as Session;
    expect(dates(run({ sessions: [s] }))).not.toContain(MON);
  });
  it('sends nothing when paused, complete or off', () => {
    expect(run({ program: { ...program, status: 'paused' } })).toEqual([]);
    expect(run({ program: { ...program, status: 'complete' }, profileDays: [0, 1] })).toEqual([]);
    expect(run({ settings: { ...on, on: false } })).toEqual([]);
    expect(run({ settings: undefined })).toEqual([]);
    expect(run({ settings: { on: true, time: 'bad' } })).toEqual([]);
  });
  it('uses the training days without a Program', () => {
    const r = run({ program: undefined, weeks: [], profileDays: [0, 3] });
    expect(dates(r)).toEqual(['2026-01-05', '2026-01-08', '2026-01-12', '2026-01-15']);
    expect(r.every((x) => x.body === NO_PROGRAM_BODY && x.title === 'Time to train')).toBe(true);
  });
  it('uses a per-day time over the base time', () => {
    const r = run({ settings: { ...on, perDay: { 2: '17:30' } } });
    expect(r.find((x) => x.date === '2026-01-07')).toMatchObject({ hour: 17, minute: 30 });
    expect(r[0]).toMatchObject({ hour: 7, minute: 0 });
  });
  it('checks the per-day time against now', () => {
    const r = run({ now: at(MON, 8), settings: { ...on, perDay: { 0: '18:00' } } });
    expect(r[0]).toMatchObject({ date: MON, hour: 18 });
  });
});

describe('time helpers', () => {
  it('parses and labels times', () => {
    expect(parseTime('07:05')).toEqual({ hour: 7, minute: 5 });
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime(undefined)).toBeNull();
    expect(timeLabel('17:30')).toBe('5:30 PM');
    expect(timeLabel('00:00')).toBe('12:00 AM');
    expect(timeLabel('12:00')).toBe('12:00 PM');
  });
  it('summarizes the reminders', () => {
    expect(reminderSummary(undefined)).toBe('Reminders: off');
    expect(reminderSummary({ on: false, time: '07:00' })).toBe('Reminders: off');
    expect(reminderSummary({ on: true, time: '17:30', perDay: { 1: '07:00' } })).toBe('Reminders: 5:30 PM (Tue 7:00 AM)');
    expect(reminderSummary({ on: true, time: '17:30', perDay: { 1: '07:00' } }, [0, 2])).toBe('Reminders: 5:30 PM');
  });
});
