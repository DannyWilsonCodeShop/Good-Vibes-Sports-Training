import { describe, expect, it } from 'vitest';
import { bestWorkingWeight, levelUpFor, warmupWeight } from './session';
import type { Session, SessionItem } from './types';
import { begin, currentIndex, logSet, logWarmup, needsWarmup } from './wizard';

const bench = (sets: [number, number][]): SessionItem => ({
  key: 'bench-press',
  name: 'Bench Press',
  group: 'Chest',
  tracking: 'weighted',
  targetSets: 3,
  activeSec: 0,
  sets: sets.map(([weight, reps]) => ({ weight, reps, at: '2027-01-01T10:00:00Z' })),
});
const past = (sets: [number, number][], goal: Session['goal'] = 'strength'): Session => ({
  id: Math.random().toString(),
  type: 'strength',
  title: 'Push Day',
  goal,
  unit: 'lb',
  startedAt: '2027-01-01T10:00:00Z',
  finishedAt: '2027-01-01T11:00:00Z',
  items: [bench(sets)],
});

describe('warm-up set', () => {
  it('is about half the working weight on the plate step', () => {
    expect(warmupWeight(120, 'lb')).toBe(60);
    expect(warmupWeight(135, 'lb')).toBe(70);
    expect(warmupWeight(null, 'lb')).toBeNull();
    expect(warmupWeight(61, 'kg')).toBe(30);
  });

  it('comes before the working sets and does not count as one', () => {
    const t = Date.parse('2027-01-20T10:00:00Z');
    let s: Session = begin({ id: 's', type: 'strength', title: 'Push', startedAt: new Date(t).toISOString(), items: [bench([])] }, t);
    expect(needsWarmup(s, s.items[0])).toBe(true);
    s = logWarmup(s, { weight: 60, reps: 10 }, t + 1000);
    expect(s.items[0].warmup).toMatchObject({ weight: 60, reps: 10 });
    expect(s.items[0].sets).toHaveLength(0);
    expect(needsWarmup(s, s.items[0])).toBe(false);
    expect(currentIndex(s)).toBe(0);
    s = logSet(s, { weight: 120, reps: 7 }, t + 2000);
    expect(s.items[0].sets).toHaveLength(1);
  });

  it('only weighted strength exercises get one', () => {
    const s: Session = { id: 's', type: 'jump', title: 'Plyo', startedAt: '', items: [{ ...bench([]), tracking: 'reps' }] };
    expect(needsWarmup(s, s.items[0])).toBe(false);
  });
});

describe('level up', () => {
  it('uses the heaviest in-range weight for the same goal', () => {
    const h = [past([[115, 9], [120, 7], [125, 5]]), past([[200, 11]], 'endurance')];
    expect(bestWorkingWeight(h, 'bench-press', 'strength', 'lb')).toBe(120);
    expect(bestWorkingWeight([], 'bench-press', 'strength', 'lb')).toBeNull();
  });

  it('celebrates an in-range set heavier than before, never during the first baseline', () => {
    expect(levelUpFor(120, { weight: 125, reps: 7 }, 'strength')).toEqual({ from: 120, to: 125 });
    expect(levelUpFor(120, { weight: 125, reps: 5 }, 'strength')).toBeNull(); // under range
    expect(levelUpFor(120, { weight: 120, reps: 7 }, 'strength')).toBeNull(); // same weight
    expect(levelUpFor(null, { weight: 125, reps: 7 }, 'strength')).toBeNull(); // no baseline yet
  });
});
