import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { TrainingType } from '../types';
import type { DrillId } from '../../data/calisthenics';
import { defaultIntervalPlan, intervalPlanFor } from '../intervals';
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
  it('starts the planned Calisthenics drills and ignores the old withRunDrills field', () => {
    const cali = { drills: ['prep', 'cd2', 'hsd', 'mmd1', 'mmd2', 'recovery'] as DrillId[], conditioning: 'cd2' as const, runDrills: true, easy: false };
    expect(startTarget(item('calisthenics'), { cali })).toEqual({ kind: 'calisthenics', drills: cali.drills });
    const easy = { drills: ['prep', 'hsd', 'recovery'] as DrillId[], conditioning: null, runDrills: false, easy: true };
    expect(startTarget(item('calisthenics', 'short'), { cali: easy })).toEqual({ kind: 'calisthenics', drills: easy.drills });
    expect(startTarget(item('calisthenics', undefined, { withRunDrills: true }), { cali: easy })).toEqual({ kind: 'calisthenics', drills: easy.drills });
  });
  it('maps Run and the speed variant', () => {
    expect(startTarget(item('run'))).toEqual({ kind: 'run', speed: false });
    expect(startTarget(item('run', 'speed'))).toEqual({ kind: 'run', speed: true, intervals: defaultIntervalPlan() });
    expect(startTarget(item('run', 'speed'), { intervalWeek: { phase: 'build', weekInPhase: 3, phaseWeeks: 6 } })).toEqual({
      kind: 'run',
      speed: true,
      intervals: intervalPlanFor('build', 3, 6, 30),
    });
    expect(startTarget(item('run', 'speed'), { intervalWeek: { phase: 'peak', weekInPhase: 2, phaseWeeks: 2 } })).toMatchObject({
      intervals: { sprints: 8, sprintSec: 45, restSec: 75 },
    });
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

  it('no longer sets withRunDrills on planned items', () => {
    for (const phase of ['foundation', 'build', 'peak'] as const) expect(workouts(profile({ goals: ['run'] }), phase).some((i) => i.withRunDrills)).toBe(false);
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
        }
      }),
      { numRuns: 100 },
    );
  });
});
