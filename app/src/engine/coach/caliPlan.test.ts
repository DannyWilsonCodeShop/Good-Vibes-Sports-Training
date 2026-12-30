import { describe, expect, it as spec } from 'vitest';
import { buildCalisthenicsSession } from '../calisthenics';
import { caliPlanLabel, planCaliDrills, type CaliPlan } from './caliPlan';
import { addDays } from './program';
import { defaultProfile, type CoachProfile, type Phase, type PlannedWorkout, type ProgramWeek, type Weekday } from './types';
const START = '2025-01-06'; // a Monday
const PAST = '2025-01-01';
const profile = (over: Partial<CoachProfile> = {}): CoachProfile => ({
  ...defaultProfile(3),
  equipment: { gym: true, dumbbells: true, court: true, route: true, mat: true },
  ...over,
});
const w = (n: number, phase: Phase, items: PlannedWorkout[]): ProgramWeek => ({
  programId: 'p',
  n,
  weekStart: addDays(START, (n - 1) * 7),
  phase,
  focus: '',
  items,
  notes: [],
});
const it = (n: number, day: Weekday, type: NonNullable<PlannedWorkout['type']>, extra: Partial<PlannedWorkout> = {}): PlannedWorkout => ({
  id: `w${n}-${day}-${type}`,
  day,
  kind: 'workout',
  type,
  intensity: 'moderate',
  minutes: 30,
  ...extra,
});
const test = (n: number, day: Weekday): PlannedWorkout => ({ id: `w${n}-${day}-test`, day, kind: 'test', intensity: 'hard', minutes: 30, variant: 'mid' });
/** Calisthenics items on the given days, one per week-day, for a phase. */
const cals = (n: number, days: Weekday[], extra: Partial<PlannedWorkout> = {}) => days.map((d) => it(n, d, 'calisthenics', extra));
const cds = (weeks: ProgramWeek[], p: CoachProfile = profile(), today = PAST) => {
  const m = planCaliDrills(weeks, p, today);
  return weeks.flatMap((x) => x.items.filter((i) => i.type === 'calisthenics').map((i) => m.get(i.id)?.conditioning));
};
describe('planCaliDrills phase orders', () => {
  spec('foundation rotates cd1, cd2, cd1', () => {
    expect(cds([w(1, 'foundation', cals(1, [0, 2, 4])), w(2, 'foundation', cals(2, [0]))])).toEqual(['cd1', 'cd2', 'cd1', 'cd2']);
  });
  spec('build rotates cd1, cd2, cd3 and always has prep first and recovery last', () => {
    const weeks = [w(1, 'build', cals(1, [0, 2, 4])), w(2, 'build', cals(2, [0]))];
    expect(cds(weeks)).toEqual(['cd1', 'cd2', 'cd3', 'cd1']);
    const m = planCaliDrills(weeks, profile(), PAST);
    expect(m.get('w1-2-calisthenics')?.drills).toEqual(['prep', 'cd2', 'recovery']);
  });
  spec('peak follows goals: run/sport, strength/muscle, mixed', () => {
    const weeks = [w(1, 'peak', cals(1, [0, 2, 4, 6])), w(2, 'peak', cals(2, [0]))];
    expect(cds(weeks, profile({ goals: ['sport'] }))).toEqual(['cd3', 'cd1', 'cd3', 'cd2', 'cd3']);
    expect(cds(weeks, profile({ goals: ['muscle'] }))).toEqual(['cd1', 'cd2', 'cd1', 'cd2', 'cd1']);
    expect(cds(weeks, profile({ goals: ['run', 'strength'] }))).toEqual(['cd1', 'cd2', 'cd3', 'cd1', 'cd2']);
    expect(cds(weeks, profile({ goals: ['general'] }))).toEqual(['cd1', 'cd2', 'cd3', 'cd1', 'cd2']);
  });
  spec('restarts the order when the phase changes', () => {
    expect(cds([w(1, 'foundation', cals(1, [0])), w(2, 'build', cals(2, [0]))])).toEqual(['cd1', 'cd1']);
  });
});
describe('easy, taper and test', () => {
  spec('uses prep, hsd, recovery with no conditioning and no run drills, and does not move the rotation', () => {
    const weeks = [
      w(1, 'build', [it(1, 0, 'calisthenics'), it(1, 1, 'run'), it(1, 2, 'calisthenics', { variant: 'short' }), it(1, 4, 'calisthenics')]),
      w(2, 'taper', cals(2, [0])),
      w(3, 'test', cals(3, [0])),
    ];
    const m = planCaliDrills(weeks, profile(), PAST);
    const easy: CaliPlan = { drills: ['prep', 'hsd', 'recovery'], conditioning: null, runDrills: false, easy: true };
    expect(m.get('w1-2-calisthenics')).toEqual(easy);
    expect(m.get('w2-0-calisthenics')).toEqual(easy);
    expect(m.get('w3-0-calisthenics')).toEqual(easy);
    expect(m.get('w1-0-calisthenics')?.conditioning).toBe('cd1');
    expect(m.get('w1-4-calisthenics')?.conditioning).toBe('cd2');
  });
});
describe('cd3 block and carry', () => {
  spec('moves cd3 off the day before a test and keeps it due', () => {
    // build: Mon cd1, Tue cd2, Fri would be cd3 but Saturday is a test, next Mon gets cd3.
    const weeks = [w(1, 'build', [...cals(1, [0, 1, 4]), test(1, 5)]), w(2, 'build', cals(2, [0, 2]))];
    expect(cds(weeks)).toEqual(['cd1', 'cd2', 'cd1', 'cd3', 'cd1']);
  });
  spec('blocks cd3 the day after Plyometrics or Basketball, also across a week edge', () => {
    const a = [w(1, 'build', [...cals(1, [0, 1]), it(1, 2, 'jump'), it(1, 3, 'calisthenics')])];
    expect(cds(a)).toEqual(['cd1', 'cd2', 'cd1']);
    const b = [w(1, 'build', [...cals(1, [0, 1]), it(1, 6, 'hoops')]), w(2, 'build', cals(2, [0, 2]))];
    expect(cds(b)).toEqual(['cd1', 'cd2', 'cd1', 'cd3']);
  });
  spec('swaps inside a peak order so cd3 stays due', () => {
    const weeks = [w(1, 'peak', [it(1, 0, 'jump'), ...cals(1, [1, 2, 3, 4])])];
    expect(cds(weeks, profile({ goals: ['run'] }))).toEqual(['cd1', 'cd3', 'cd3', 'cd2']);
  });
});
describe('running drills', () => {
  const build = (extra: PlannedWorkout[] = []) => [w(1, 'build', [...cals(1, [0]), ...extra])];
  const run = (weeks: ProgramWeek[], p = profile({ goals: ['run'] })) => planCaliDrills(weeks, p, PAST).get('w1-0-calisthenics')!;
  spec('are added after the Conditioning Drill in build weeks with a Run', () => {
    const p = run(build([it(1, 3, 'run')]));
    expect(p.runDrills).toBe(true);
    expect(p.drills).toEqual(['prep', 'cd1', 'hsd', 'mmd1', 'mmd2', 'recovery']);
    expect(run(build()).runDrills).toBe(false);
  });
  spec('are not added when Run is not allowed or the next day is a test', () => {
    expect(run(build([it(1, 3, 'run')]), profile({ skip: ['running'] })).runDrills).toBe(false);
    expect(run(build([it(1, 3, 'run'), test(1, 1)])).runDrills).toBe(false);
  });
  spec('are added in peak weeks only with a run or sport goal', () => {
    const peak = [w(1, 'peak', cals(1, [0]))];
    expect(run(peak).runDrills).toBe(true);
    expect(run(peak, profile({ goals: ['sport'] })).runDrills).toBe(true);
    expect(run(peak, profile({ goals: ['muscle'] })).runDrills).toBe(false);
  });
  spec('are never added in foundation weeks', () => {
    expect(run([w(1, 'foundation', [...cals(1, [0]), it(1, 3, 'run')])]).runDrills).toBe(false);
  });
});
describe('carry-over, determinism, done items', () => {
  spec('skips past items that are not done so the drill carries over', () => {
    const weeks = [w(1, 'build', cals(1, [0, 2, 4]))];
    // Monday not done and in the past: it does not advance, Wednesday (today) gets cd1.
    expect(cds(weeks, profile(), '2025-01-08')).toEqual(['cd1', 'cd1', 'cd2']);
  });
  spec('counts done items and future items', () => {
    const weeks = [w(1, 'build', [it(1, 0, 'calisthenics', { done: 's1' }), ...cals(1, [2, 4])])];
    expect(cds(weeks, profile(), '2025-01-08')).toEqual(['cd1', 'cd2', 'cd3']);
  });
  spec('gives the same result every time and does not change its input', () => {
    const weeks = [w(1, 'peak', cals(1, [0, 2, 4])), w(2, 'build', [...cals(2, [1]), it(2, 3, 'run')])];
    const before = JSON.stringify(weeks);
    const a = planCaliDrills(weeks, profile({ goals: ['run'] }), '2025-01-08');
    const b = planCaliDrills(weeks, profile({ goals: ['run'] }), '2025-01-08');
    expect([...a]).toEqual([...b]);
    expect(JSON.stringify(weeks)).toBe(before);
  });
});
describe('labels and session', () => {
  spec('names the plan', () => {
    expect(caliPlanLabel({ drills: [], conditioning: 'cd2', runDrills: false, easy: false })).toBe('Conditioning Drill 2');
    expect(caliPlanLabel({ drills: [], conditioning: 'cd3', runDrills: true, easy: false })).toBe('Conditioning Drill 3 + running drills');
    expect(caliPlanLabel({ drills: [], conditioning: null, runDrills: false, easy: true })).toBe('Easy: hip and stretch');
  });
  spec('builds the planned drills in order and titles the easy session', () => {
    const now = new Date('2025-01-06T10:00:00Z');
    const run = buildCalisthenicsSession(['prep', 'cd1', 'hsd', 'mmd1', 'mmd2', 'recovery'], 'a', now, true);
    expect(run.title).toBe('Calisthenics + running drills');
    const groups = run.items.map((x) => x.group).filter((g, i, arr) => arr.indexOf(g) === i);
    expect(groups.length).toBe(6);
    expect(groups[1]).toMatch(/Conditioning/);
    expect(groups[2]).toMatch(/Hip/);
    expect(buildCalisthenicsSession(['prep', 'hsd', 'recovery'], 'b', now, true).title).toBe('Calisthenics · Easy');
    expect(buildCalisthenicsSession(['prep', 'cd2', 'recovery'], 'c', now, true).title).toBe('Calisthenics');
  });
});
