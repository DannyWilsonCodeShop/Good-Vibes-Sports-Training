import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { allowedTypes, planWeek, violations, type PlanWeekOpts } from './rules';
import { defaultProfile, type CoachProfile, type Phase, type PlanType, type PlannedWorkout, type Weekday } from './types';

const TYPES: PlanType[] = ['strength', 'jump', 'calisthenics', 'yoga', 'hoops', 'run'];
const LEVELS = ['new', 'some', 'experienced'] as const;
const GOALS = ['strength', 'muscle', 'run', 'sport', 'general', 'mobility', 'habit'] as const;
const PHASES: Phase[] = ['foundation', 'build', 'peak', 'taper', 'test'];
const RUNS = { numRuns: 100 };

const arbDays = fc.subarray([0, 1, 2, 3, 4, 5, 6] as Weekday[], { minLength: 1 });
const arbEquipment = fc.record({
  gym: fc.boolean(),
  dumbbells: fc.boolean(),
  court: fc.boolean(),
  route: fc.boolean(),
  mat: fc.boolean(),
});

const arbProfile: fc.Arbitrary<CoachProfile> = fc
  .record({
    perWeek: fc.integer({ min: 1, max: 7 }),
    goals: fc.subarray([...GOALS], { minLength: 0, maxLength: 2 }).chain((g) => fc.shuffledSubarray(g, { minLength: g.length })),
    level: fc.record({ lifting: fc.constantFrom(...LEVELS), running: fc.constantFrom(...LEVELS), yoga: fc.constantFrom(...LEVELS) }),
    days: arbDays,
    backToBack: fc.boolean(),
    minutes: fc.constantFrom(30 as const, 45 as const, 60 as const, 90 as const),
    equipment: arbEquipment,
    sport: fc.record({ basketball: fc.boolean(), inSeason: fc.boolean(), learn: fc.boolean() }),
    avoid: fc.subarray(TYPES),
    skip: fc.subarray(['jumping', 'floor', 'running', 'lifting'] as const),
    canRun20: fc.boolean(),
    yogaDay: fc.boolean(),
    adjust: fc.boolean(),
  })
  .map((r) => ({ ...defaultProfile(r.perWeek), ...r, skip: [...r.skip] }) as CoachProfile);

const arbFixedTest = fc.option(
  fc.integer({ min: 0, max: 6 }).map(
    (day): PlannedWorkout => ({ id: `test-${day}`, day: day as Weekday, kind: 'test', intensity: 'moderate', minutes: 30, variant: 'pre' }),
  ),
  { nil: undefined },
);

const arbOpts: fc.Arbitrary<PlanWeekOpts> = fc
  .record({
    phase: fc.option(fc.constantFrom(...PHASES), { nil: undefined }),
    taper: fc.boolean(),
    test: arbFixedTest,
    phaseWeek: fc.option(fc.integer({ min: 1, max: 9 }), { nil: undefined }),
  })
  .map(({ phase, taper, test, phaseWeek }) => {
    const o: PlanWeekOpts = {};
    if (phaseWeek) o.phaseWeek = phaseWeek;
    if (phase) o.phase = phase;
    if (taper) o.taper = true;
    if (test) o.fixed = [test];
    return o;
  });

// Mondays only.
const arbWeekStart = fc.integer({ min: 0, max: 200 }).map((w) => {
  const d = new Date(Date.UTC(2025, 0, 6 + w * 7));
  return d.toISOString().slice(0, 10);
});

const workouts = (w: { items: PlannedWorkout[] }) => w.items.filter((i) => i.kind === 'workout');

describe('weekly planner properties', () => {
  // Feature: ai-training-guide, Property 1: Week size and days
  it('Property 1: Week size and days. Validates: Requirements 3.1, 3.2', () => {
    fc.assert(
      fc.property(arbProfile, arbWeekStart, arbOpts, (profile, ws, opts) => {
        const week = planWeek(profile, [], ws, opts);
        const items = workouts(week);
        const testDays = new Set((opts.fixed ?? []).filter((f) => f.kind === 'test').map((f) => f.day as number));
        const free = [...new Set(profile.days)].filter((d) => !testDays.has(d));
        const target = opts.taper ? Math.ceil(profile.perWeek / 2) : profile.perWeek;
        const expected = Math.min(target, free.length);
        const reduced = week.notes.some((n) => /dropped|Scheduled \d+ of \d+|No workout types/.test(n));
        if (reduced) expect(items.length).toBeLessThanOrEqual(expected);
        else expect(items.length).toBe(expected);
        const days = items.map((i) => i.day);
        expect(new Set(days).size).toBe(days.length);
        for (const i of items) {
          expect(profile.days).toContain(i.day);
          expect(testDays.has(i.day)).toBe(false);
        }
      }),
      RUNS,
    );
  });

  // Feature: ai-training-guide, Property 2: Spacing rules always hold
  it('Property 2: Spacing rules always hold. Validates: Requirements 3.3, 3.4, 3.5, 3.8', () => {
    fc.assert(
      fc.property(arbProfile, arbWeekStart, arbOpts, (profile, ws, opts) => {
        expect(violations(planWeek(profile, [], ws, opts))).toEqual([]);
      }),
      RUNS,
    );
  });

  // Feature: ai-training-guide, Property 3: Exclusions and equipment are respected
  it('Property 3: Exclusions and equipment are respected. Validates: Requirements 3.10, 3.11', () => {
    fc.assert(
      fc.property(arbProfile, arbWeekStart, arbOpts, (profile, ws, opts) => {
        const week = planWeek(profile, [], ws, opts);
        const allowed = allowedTypes(profile);
        for (const i of workouts(week)) expect(allowed).toContain(i.type);
        if (!profile.equipment.gym && !profile.equipment.dumbbells) {
          expect(workouts(week).some((i) => i.type === 'strength')).toBe(false);
          // Strength is substituted by Calisthenics when allowed: a week with workouts is never empty because of it.
          const testDays = new Set((opts.fixed ?? []).map((f) => f.day as number));
          const hasFree = profile.days.some((d) => !testDays.has(d));
          if (allowed.includes('calisthenics') && hasFree) expect(workouts(week).length).toBeGreaterThan(0);
        }
        for (const t of profile.avoid) expect(workouts(week).some((i) => i.type === t)).toBe(false);
      }),
      RUNS,
    );
  });

  // Feature: ai-training-guide, Property 4: Deterministic and balanced
  it('Property 4: Deterministic and balanced. Validates: Requirements 3.6', () => {
    const arbFull = fc
      .record({
        perWeek: fc.integer({ min: 4, max: 7 }),
        goals: fc.subarray([...GOALS], { minLength: 0, maxLength: 2 }),
        backToBack: fc.boolean(),
        minutes: fc.constantFrom(30 as const, 45 as const, 60 as const, 90 as const),
        canRun20: fc.boolean(),
        phase: fc.option(fc.constantFrom(...PHASES), { nil: undefined }),
        ws: arbWeekStart,
      })
      .map(({ phase, ws, ...r }) => ({
        profile: {
          ...defaultProfile(r.perWeek),
          ...r,
          equipment: { gym: true, dumbbells: true, court: true, route: true, mat: true },
          days: [0, 1, 2, 3, 4, 5, 6] as Weekday[],
          avoid: [],
          skip: [],
        } as CoachProfile,
        phase,
        ws,
      }));
    fc.assert(
      fc.property(arbFull, ({ profile, phase, ws }) => {
        const opts: PlanWeekOpts = phase ? { phase } : {};
        const a = planWeek(profile, [], ws, opts);
        const b = planWeek(profile, [], ws, opts);
        expect(b).toEqual(a);
        const types = workouts(a).map((i) => i.type as PlanType);
        const sm = types.filter((t) => t === 'strength' || t === 'calisthenics').length;
        const em = types.filter((t) => t === 'run' || t === 'calisthenics' || t === 'hoops' || t === 'yoga').length;
        expect(sm).toBeGreaterThanOrEqual(2);
        expect(em).toBeGreaterThanOrEqual(2);
      }),
      RUNS,
    );
  });
});
