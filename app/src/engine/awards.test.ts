import { describe, expect, it } from 'vitest';
import { BADGES, dayStreak, earnedBadges, goalStreak, newBadges, weekStreak } from './awards';
import { FULL_FLOW } from '../data/yoga';
import { flowSeconds } from './yoga';
import type { BodyWeight, Session } from './types';
import { weeklyStats } from './weekly';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).toISOString();
let n = 0;
const wk = (startedAt: string, extra: Partial<Session> = {}): Session => ({
  id: `s${n++}`,
  type: 'strength',
  title: 'Workout',
  startedAt,
  finishedAt: startedAt,
  durationSec: 3600,
  items: [],
  ...extra,
});
const earned = (s: Session[], bw: BodyWeight[] = [], unit: 'lb' | 'kg' = 'lb', goal = 3) =>
  earnedBadges(s, [], bw, unit, new Date(2030, 0, 1), goal);

describe('dayStreak', () => {
  const now = new Date(2027, 0, 20, 15); // Wed
  it('counts today once a workout is finished', () => {
    const s = [wk(at(2027, 1, 18)), wk(at(2027, 1, 19)), wk(at(2027, 1, 20))];
    expect(dayStreak(s, now)).toEqual({ current: 3, best: 3 });
  });
  it('keeps counting up to yesterday when today has none', () => {
    expect(dayStreak([wk(at(2027, 1, 18)), wk(at(2027, 1, 19))], now).current).toBe(2);
  });
  it('is 0 after a full empty day, and keeps the best', () => {
    const s = [wk(at(2027, 1, 14)), wk(at(2027, 1, 15)), wk(at(2027, 1, 16)), wk(at(2027, 1, 18))];
    expect(dayStreak(s, now)).toEqual({ current: 0, best: 3 });
  });
  it('ignores unfinished sessions', () => {
    expect(dayStreak([wk(at(2027, 1, 20), { finishedAt: undefined })], now).current).toBe(0);
  });
});

describe('weekStreak', () => {
  const now = new Date(2027, 0, 20); // week of Mon Jan 18
  it('uses last week when this week has none', () => {
    expect(weekStreak([wk(at(2027, 1, 5)), wk(at(2027, 1, 12))], now).current).toBe(2);
  });
  it('a missed week breaks it and best remembers', () => {
    const s = [wk(at(2026, 12, 15)), wk(at(2026, 12, 22)), wk(at(2026, 12, 29)), wk(at(2027, 1, 19))];
    expect(weekStreak(s, now)).toEqual({ current: 1, best: 3 });
  });
  it('is 0 when last week is also empty', () => {
    expect(weekStreak([wk(at(2027, 1, 5))], now).current).toBe(0);
  });
});

describe('goalStreak', () => {
  const st = (met: boolean[]) => met.map((m, i) => ({ start: `w${i}`, count: 0, goal: 1, met: m }));
  it('current week counts only once met', () => {
    expect(goalStreak(st([true, true, false]))).toEqual({ current: 2, best: 2 });
    expect(goalStreak(st([true, true, true]))).toEqual({ current: 3, best: 3 });
  });
  it('best survives a break', () => {
    expect(goalStreak(st([true, true, true, false, true, false]))).toEqual({ current: 1, best: 3 });
  });
  it('works on weeklyStats output', () => {
    const now = new Date(2027, 0, 20);
    const s = [wk(at(2027, 1, 12)), wk(at(2027, 1, 13)), wk(at(2027, 1, 14))];
    expect(goalStreak(weeklyStats(s, 3, now, 3)).current).toBe(1);
  });
});

describe('badges', () => {
  it('has unique ids', () => {
    expect(new Set(BADGES.map((x) => x.id)).size).toBe(BADGES.length);
  });
  it('workout counts', () => {
    const s = Array.from({ length: 10 }, (_, i) => wk(at(2027, 1, 1 + i * 3)));
    const e = earned(s);
    expect(e.get('workouts-1')).toBe('2027-01-01');
    expect(e.get('workouts-10')).toBe('2027-01-28');
    expect(e.has('workouts-25')).toBe(false);
  });
  it('training types', () => {
    const e = earned([wk(at(2027, 1, 1), { type: 'jump' }), wk(at(2027, 1, 2), { type: 'run' })]);
    expect(e.has('type-jump') && e.has('type-run')).toBe(true);
    expect(e.has('type-strength')).toBe(false);
    expect(e.has('type-all')).toBe(false);
  });
  it('first calisthenics, all four types and all five types', () => {
    const four = [
      wk(at(2027, 1, 1), { type: 'strength' }),
      wk(at(2027, 1, 2), { type: 'jump' }),
      wk(at(2027, 1, 3), { type: 'hoops' }),
      wk(at(2027, 1, 4), { type: 'run' }),
    ];
    const e4 = earned(four);
    expect(e4.get('type-all')).toBe('2027-01-04');
    expect(e4.has('type-five')).toBe(false);
    expect(e4.has('type-calisthenics')).toBe(false);
    const e5 = earned([...four, wk(at(2027, 1, 9), { type: 'calisthenics' })]);
    expect(e5.get('type-calisthenics')).toBe('2027-01-09');
    expect(e5.get('type-five')).toBe('2027-01-09');
    expect(e5.get('type-all')).toBe('2027-01-04');
    const cali = earned([wk(at(2027, 1, 1), { type: 'calisthenics' })]);
    expect(cali.has('type-five')).toBe(false);
    expect(cali.get('workouts-1')).toBe('2027-01-01');
  });
  it('first yoga, full flow (80% of the length) and all six types', () => {
    const five = ['strength', 'jump', 'hoops', 'run', 'calisthenics'] as const;
    const base = five.map((t, i) => wk(at(2027, 1, 1 + i), { type: t }));
    expect(earned(base).has('type-six')).toBe(false);
    const yogaShort = wk(at(2027, 1, 7), { type: 'yoga', yoga: { kind: 'short', startedAt: 0, pausedMs: 0, skippedMs: 0 } });
    const e = earned([...base, yogaShort]);
    expect(e.get('type-yoga')).toBe('2027-01-07');
    expect(e.get('type-six')).toBe('2027-01-07');
    expect(e.get('type-five')).toBe('2027-01-05');
    expect(e.has('yoga-full')).toBe(false);
    const full = (sec: number) => wk(at(2027, 1, 8), { type: 'yoga', durationSec: sec, yoga: { kind: 'full', startedAt: 0, pausedMs: 0, skippedMs: 0 } });
    const need = 0.8 * flowSeconds(FULL_FLOW);
    expect(earned([full(need - 1)]).has('yoga-full')).toBe(false);
    expect(earned([full(need)]).get('yoga-full')).toBe('2027-01-08');
    // flow position counts skipped time; too many skipped steps blocks the badge
    const sk = (skippedMs: number, skipped: number[]) =>
      wk(at(2027, 1, 9), { type: 'yoga', durationSec: need - skippedMs / 1000, yoga: { kind: 'full', startedAt: 0, pausedMs: 0, skippedMs, skipped } });
    expect(earned([sk(60000, [0, 1])]).get('yoga-full')).toBe('2027-01-09');
    const tooMany = Array.from({ length: Math.floor(0.2 * FULL_FLOW.length) + 1 }, (_, i) => i);
    expect(earned([sk(60000, tooMany)]).has('yoga-full')).toBe(false);
  });
  it('counts yoga in workouts and streaks', () => {
    const y = (d: number) => wk(at(2027, 1, d), { type: 'yoga' });
    expect(earned([y(1), y(2), y(3)]).get('days-3')).toBe('2027-01-03');
  });
  it('day and week streaks', () => {
    const e = earned(Array.from({ length: 7 }, (_, i) => wk(at(2027, 1, 4 + i))));
    expect(e.get('days-3')).toBe('2027-01-06');
    expect(e.get('days-7')).toBe('2027-01-10');
    expect(e.has('days-14')).toBe(false);
    expect(e.has('weeks-4')).toBe(false);
    const w = earned(Array.from({ length: 4 }, (_, i) => wk(at(2027, 1, 4 + i * 7))));
    expect(w.get('weeks-4')).toBe('2027-01-25');
  });
  it('weekly goal uses the goal recorded on each workout', () => {
    const s = [wk(at(2027, 1, 4), { weeklyGoal: 2 }), wk(at(2027, 1, 5), { weeklyGoal: 2 })];
    expect(earned(s).get('goal-1')).toBe('2027-01-05');
    expect(earned([wk(at(2027, 1, 4))]).has('goal-1')).toBe(false);
  });
  it('strength baseline and level-ups', () => {
    const item = { key: 'k', name: 'n', group: 'g', tracking: 'weighted' as const, targetSets: 3, sets: [], activeSec: 0, levelUp: { from: 100, to: 105 } };
    const e = earned([wk(at(2027, 1, 1)), wk(at(2027, 1, 3), { items: [item] })]);
    expect(e.get('strength-baseline')).toBe('2027-01-01');
    expect(e.get('strength-lvl-1')).toBe('2027-01-03');
    expect(e.has('strength-lvl-10')).toBe(false);
  });
  it('open play sessions and hours', () => {
    const op = (d: number) => wk(at(2027, 1, d), { type: 'hoops', mode: 'openplay', durationSec: 7200 });
    const e = earned([1, 2, 3, 4, 5].map(op));
    expect(e.get('hoops-5')).toBe('2027-01-05');
    expect(e.get('hoops-10h')).toBe('2027-01-05');
  });
  it('run totals in miles or km', () => {
    const run = (d: number, m: number) => wk(at(2027, 1, d), { type: 'run', runData: { unit: 'mi', points: [], distanceM: m, splits: [], pausedTotalMs: 0 } });
    const s = [run(1, 8000), run(2, 9000)]; // 17 km, 10.56 mi
    expect(earned(s, [], 'lb').get('run-10')).toBe('2027-01-02');
    expect(earned(s, [], 'kg').get('run-10')).toBe('2027-01-02');
    expect(earned([run(1, 8000)], [], 'lb').has('run-10')).toBe(false);
    expect(earned([run(1, 16100)], [], 'kg').has('run-10')).toBe(true);
  });
  it('body weight 4 weeks in a row', () => {
    const w = (date: string): BodyWeight => ({ id: date, date, weight: 150, unit: 'lb' });
    expect(earned([], [w('2027-01-04'), w('2027-01-12'), w('2027-01-19'), w('2027-01-27')]).get('weigh-4')).toBe('2027-01-27');
    expect(earned([], [w('2027-01-04'), w('2027-01-12'), w('2027-01-27')]).has('weigh-4')).toBe(false);
  });
  it('time of day', () => {
    const e = earned([wk(at(2027, 1, 1, 6)), wk(at(2027, 1, 2, 21))]);
    expect(e.get('time-early')).toBe('2027-01-01');
    expect(e.get('time-night')).toBe('2027-01-02');
    const none = earned([wk(at(2027, 1, 1, 7)), wk(at(2027, 1, 2, 20))]);
    expect(none.has('time-early') || none.has('time-night')).toBe(false);
  });
  it('comeback after 14 days', () => {
    expect(earned([wk(at(2027, 1, 1)), wk(at(2027, 1, 14))]).has('comeback')).toBe(false);
    expect(earned([wk(at(2027, 1, 1)), wk(at(2027, 1, 15))]).get('comeback')).toBe('2027-01-15');
  });
  it('newBadges lists only additions', () => {
    const a = earned([wk(at(2027, 1, 1))]);
    const b = earned([wk(at(2027, 1, 1)), wk(at(2027, 1, 2, 6))]);
    expect(newBadges(a, b)).toEqual(['time-early']);
  });
});
