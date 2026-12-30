import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { TrainingType } from '../types';
import { plannedDrills } from '../calisthenics';
import { planWeek } from './rules';
import { startTarget } from './startTarget';
import { defaultProfile, type CoachProfile, type PlannedWorkout } from './types';

const item = (type: TrainingType | undefined, variant?: PlannedWorkout['variant'], extra: Partial<PlannedWorkout> = {}): PlannedWorkout => ({
  id: 'x',
  day: 1,
  kind: 'workout',
  type,
  intensity: 'moderate',
  minutes: 30,
  ...(variant ? { variant } : {}),
  ...extra,
});

describe('startTarget', () => {
  it('maps Yoga variants to flows', () => {
    expect(startTarget(item('yoga', 'short'))).toEqual({ kind: 'yoga', flow: 'short' });
    expect(startTarget(item('yoga', 'full'))).toEqual({ kind: 'yoga', flow: 'full' });
  });
  it('maps Basketball variants to drills or Open play', () => {
    expect(startTarget(item('hoops', 'drills'))).toEqual({ kind: 'hoops', mode: 'drills' });
    expect(startTarget(item('hoops', 'open'))).toEqual({ kind: 'hoops', mode: 'open' });
  });
  it('adds running drills to Calisthenics only when planned', () => {
    expect(startTarget(item('calisthenics'))).toEqual({ kind: 'calisthenics', runDrills: false });
    expect(startTarget(item('calisthenics', 'short'))).toEqual({ kind: 'calisthenics', runDrills: false });
    expect(startTarget(item('calisthenics', undefined, { withRunDrills: true }))).toEqual({ kind: 'calisthenics', runDrills: true });
  });
  it('maps Run and the speed variant', () => {
    expect(startTarget(item('run'))).toEqual({ kind: 'run', speed: false });
    expect(startTarget(item('run', 'speed'))).toEqual({ kind: 'run', speed: true });
  });
  it('maps Strength to the planned day and Plyometrics to its next day', () => {
    expect(startTarget(item('strength'), { strengthDay: 'Pull' })).toEqual({ kind: 'strength', day: 'Pull' });
    expect(startTarget(item('strength'))).toEqual({ kind: 'strength' });
    expect(startTarget(item('jump'))).toEqual({ kind: 'jump' });
  });
  it('returns null for tests, check-ins and items without a type', () => {
    expect(startTarget({ ...item('run'), kind: 'test' })).toBeNull();
    expect(startTarget({ ...item('run'), kind: 'checkin' })).toBeNull();
    expect(startTarget(item(undefined))).toBeNull();
  });
  it('lists the running drills after the default ones when planned', () => {
    expect(plannedDrills([], false)).toEqual(['prep', 'cd1', 'recovery']);
    expect(plannedDrills([], true)).toEqual(['prep', 'cd1', 'recovery', 'hsd', 'mmd1', 'mmd2']);
  });
});

describe('Planner sets what Start needs', () => {
  const WEEK = '2025-01-06';
  const profile = (over: Partial<CoachProfile> = {}): CoachProfile => ({
    ...defaultProfile(5),
    perWeek: 5,
    minutes: 90,
    canRun20: true,
    equipment: { gym: true, dumbbells: true, court: true, route: true, mat: true },
    sport: { basketball: true, inSeason: false },
    goals: ['run', 'sport'],
    ...over,
  });
  const workouts = (p: CoachProfile, phase: 'foundation' | 'build' | 'peak') => planWeek(p, [], WEEK, { phase }).items.filter((i) => i.kind === 'workout');

  it('flags Calisthenics with running drills on Build weeks that have a Run', () => {
    const items = workouts(profile({ goals: ['run'] }), 'build');
    expect(items.some((i) => i.type === 'run')).toBe(true);
    const cals = items.filter((i) => i.type === 'calisthenics');
    expect(cals.length).toBeGreaterThan(0);
    expect(cals.every((i) => i.withRunDrills === true)).toBe(true);
  });
  it('does not flag other phases or other types', () => {
    for (const phase of ['foundation', 'peak'] as const) expect(workouts(profile(), phase).some((i) => i.withRunDrills)).toBe(false);
    expect(workouts(profile(), 'build').filter((i) => i.type !== 'calisthenics').some((i) => i.withRunDrills)).toBe(false);
  });
  it('gives every Yoga and Basketball item a variant Start can use', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 7 }), fc.constantFrom(30, 45, 60, 90), fc.constantFrom('foundation', 'build', 'peak'), (perWeek, minutes, phase) => {
        const p = profile({ perWeek, minutes: minutes as CoachProfile['minutes'] });
        const a = planWeek(p, [], WEEK, { phase });
        expect(planWeek(p, [], WEEK, { phase })).toEqual(a);
        for (const i of a.items.filter((x) => x.kind === 'workout')) {
          if (i.type === 'yoga') expect(['short', 'full']).toContain(i.variant);
          if (i.type === 'hoops') expect(['drills', 'open']).toContain(i.variant);
          if (i.withRunDrills) expect(i.type).toBe('calisthenics');
        }
      }),
      { numRuns: 100 },
    );
  });
});
