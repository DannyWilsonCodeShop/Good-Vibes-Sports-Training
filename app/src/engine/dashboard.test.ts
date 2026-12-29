import { describe, expect, it } from 'vitest';
import { agoLabel, lastWorkout, nextBadge, nextBadgeText, toGoLabel, weekSummary } from './dashboard';
import type { Session, SessionItem } from './types';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).toISOString();
let n = 0;
const wk = (startedAt: string, extra: Partial<Session> = {}): Session => ({
  id: `s${n++}`,
  type: 'strength',
  title: 'Workout',
  startedAt,
  finishedAt: new Date(new Date(startedAt).getTime() + 3600_000).toISOString(),
  durationSec: 3600,
  items: [],
  ...extra,
});
const item = (done: boolean, extra: Partial<SessionItem> = {}): SessionItem => ({
  key: `k${n++}`,
  name: 'x',
  group: 'g',
  tracking: 'check',
  targetSets: 1,
  sets: done ? [{ weight: 0, reps: 1, at: at(2027, 1, 1) }] : [],
  activeSec: 0,
  ...extra,
});

const now = new Date(2027, 0, 20, 15); // Wed

describe('lastWorkout', () => {
  it('returns null with no finished session', () => {
    expect(lastWorkout([], now)).toBeNull();
    expect(lastWorkout([wk(at(2027, 1, 20), { finishedAt: undefined })], now)).toBeNull();
  });
  it('ignores unfinished sessions and picks the latest finished', () => {
    const a = wk(at(2027, 1, 18), { title: 'A' });
    const b = wk(at(2027, 1, 19), { title: 'B' });
    const open = wk(at(2027, 1, 20), { finishedAt: undefined, title: 'C' });
    const r = lastWorkout([b, open, a], now)!;
    expect(r.title).toBe('B');
    expect(r.daysAgo).toBe(1);
  });
  it('daysAgo is 0 today, 1 yesterday, 3 three days back', () => {
    expect(lastWorkout([wk(at(2027, 1, 20, 1))], now)!.daysAgo).toBe(0);
    expect(lastWorkout([wk(at(2027, 1, 19, 23))], now)!.daysAgo).toBe(1);
    expect(lastWorkout([wk(at(2027, 1, 17))], now)!.daysAgo).toBe(3);
  });
  it('strength counts items not dropped, singular for one', () => {
    const s = wk(at(2027, 1, 20), { items: [item(true), item(true), item(false, { dropped: true })] });
    expect(lastWorkout([s], now)!.sizeLabel).toBe('2 exercises');
    expect(lastWorkout([wk(at(2027, 1, 20), { items: [item(true)] })], now)!.sizeLabel).toBe('1 exercise');
  });
  it('calisthenics counts exercises', () => {
    const s = wk(at(2027, 1, 20), { type: 'calisthenics', items: [item(true), item(true), item(true)] });
    expect(lastWorkout([s], now)!.sizeLabel).toBe('3 exercises');
  });
  it('yoga counts completed poses', () => {
    const s = wk(at(2027, 1, 20), { type: 'yoga', mode: 'yoga', items: [item(true), item(false), item(true)] });
    expect(lastWorkout([s], now)!.sizeLabel).toBe('2 poses');
    expect(lastWorkout([wk(at(2027, 1, 20), { type: 'yoga', mode: 'yoga', items: [item(true)] })], now)!.sizeLabel).toBe('1 pose');
  });
  it('open play says Open play', () => {
    const s = wk(at(2027, 1, 20), { type: 'hoops', mode: 'openplay' });
    expect(lastWorkout([s], now)!.sizeLabel).toBe('Open play');
  });
  it('run shows distance in its unit', () => {
    const runData = { unit: 'mi' as const, points: [], distanceM: 3218.688, splits: [], pausedTotalMs: 0 };
    expect(lastWorkout([wk(at(2027, 1, 20), { type: 'run', runData })], now)!.sizeLabel).toBe('2.00 mi');
    expect(lastWorkout([wk(at(2027, 1, 20), { type: 'run' })], now)!.sizeLabel).toBe('Run');
  });
  it('minutes round durationSec, fall back to start/finish, at least 1', () => {
    expect(lastWorkout([wk(at(2027, 1, 20), { durationSec: 1590 })], now)!.minutes).toBe(27);
    expect(lastWorkout([wk(at(2027, 1, 20), { durationSec: undefined })], now)!.minutes).toBe(60);
    expect(lastWorkout([wk(at(2027, 1, 20), { durationSec: 10 })], now)!.minutes).toBe(1);
  });
});

describe('weekSummary', () => {
  it('counts Monday to Sunday only', () => {
    const s = [
      wk(at(2027, 1, 17, 23), { durationSec: 600 }), // Sunday before
      wk(at(2027, 1, 18, 0), { durationSec: 1800 }), // Monday
      wk(at(2027, 1, 24, 23), { durationSec: 1800 }), // Sunday
      wk(at(2027, 1, 25, 1), { durationSec: 600 }), // next Monday
      wk(at(2027, 1, 19), { finishedAt: undefined, durationSec: 999 }),
    ];
    expect(weekSummary(s, 5, now)).toEqual({ workouts: 2, goal: 5, minutes: 60 });
  });
  it('rounds the minute total', () => {
    const s = [wk(at(2027, 1, 18), { durationSec: 100 }), wk(at(2027, 1, 19), { durationSec: 100 })];
    expect(weekSummary(s, 3, now).minutes).toBe(3);
  });
  it('is empty with no workouts', () => {
    expect(weekSummary([], 5, now)).toEqual({ workouts: 0, goal: 5, minutes: 0 });
  });
});

describe('nextBadge', () => {
  it('first workout badge with no history', () => {
    const r = nextBadge([], [], [], 'lb', now, 3)!;
    expect(r.badge.id).toBe('workouts-1');
    expect(r.remaining).toBe(1);
    expect(r.unit).toBe('workout');
  });
  it('picks the closest unearned badge mid-way', () => {
    // 8 workouts on separate old days: workouts-10 is 2 away; no streaks reach the next day/week badge sooner.
    const s = Array.from({ length: 8 }, (_, i) => wk(at(2026, 6, 1 + i * 3)));
    const r = nextBadge(s, [], [], 'lb', now, 3)!;
    expect(r.badge.id).toBe('workouts-10');
    expect(r.remaining).toBe(2);
  });
  it('ties go to the badge defined first', () => {
    // One workout today: workouts-10 needs 9, days-3 needs 2, weeks-4 needs 3, goal-1 needs... goal 3 -> 1 week streak? goal-1 current 0 => 1.
    const r = nextBadge([wk(at(2027, 1, 20))], [], [], 'lb', now, 3)!;
    expect(r.remaining).toBe(1);
    expect(r.badge.id).toBe('goal-1');
    // goal 1 met this week: goal-1 earned, days-3 needs 2, weeks-4 needs 3, goal-4 needs 3
    const r2 = nextBadge([wk(at(2027, 1, 20))], [], [], 'lb', now, 1)!;
    expect(r2.badge.id).toBe('days-3');
    expect(r2.remaining).toBe(2);
    expect(r2.unit).toBe('day');
  });
  it('is null when every candidate is earned', () => {
    // Daily workouts for 260 days with goal 1 earns workouts-250, days-30 and the week/goal streaks up to 52 weeks... goal-12 and weeks-52 are met.
    const s = Array.from({ length: 400 }, (_, i) => wk(new Date(2026, 0, 1 + i, 10).toISOString()));
    const late = new Date(2027, 1, 5, 15);
    expect(nextBadge(s, [], [], 'lb', late, 1)).toBeNull();
  });
});

describe('labels', () => {
  it('agoLabel', () => {
    expect(agoLabel(0)).toBe('Today');
    expect(agoLabel(1)).toBe('Yesterday');
    expect(agoLabel(3)).toBe('3 days ago');
  });
  it('toGoLabel', () => {
    const badge = { id: 'x', group: 'g', title: 'T', need: '' };
    expect(toGoLabel({ remaining: 2, unit: 'day' })).toBe('2 days to go');
    expect(toGoLabel({ remaining: 1, unit: 'day' })).toBe('1 day to go');
    expect(toGoLabel({ remaining: 1, unit: 'week' })).toBe('1 week to go');
    expect(toGoLabel({ remaining: 3, unit: 'workout' })).toBe('3 to go');
    expect(toGoLabel({ remaining: 1, unit: 'workout' })).toBe('1 to go');
    expect(nextBadgeText({ badge, remaining: 3, unit: 'workout' })).toBe('Next badge: T · 3 to go');
  });
});
