import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { planCaliDrills } from './caliPlan';
import { dateOf } from './adapt';
import { addDays, buildProgram } from './program';
import { allowedTypes } from './rules';
import { defaultProfile, type CoachProfile, type PlanType, type ProgramWeek, type Weekday } from './types';

const TYPES: PlanType[] = ['strength', 'jump', 'calisthenics', 'yoga', 'hoops', 'run'];
const LEVELS = ['new', 'some', 'experienced'] as const;
const GOALS = ['strength', 'muscle', 'run', 'sport', 'general', 'mobility', 'habit'] as const;

const arbProfile: fc.Arbitrary<CoachProfile> = fc
  .record({
    perWeek: fc.integer({ min: 1, max: 7 }),
    goals: fc.subarray([...GOALS], { minLength: 0, maxLength: 2 }).chain((g) => fc.shuffledSubarray(g, { minLength: g.length })),
    level: fc.record({ lifting: fc.constantFrom(...LEVELS), running: fc.constantFrom(...LEVELS), yoga: fc.constantFrom(...LEVELS) }),
    days: fc.subarray([0, 1, 2, 3, 4, 5, 6] as Weekday[], { minLength: 1 }),
    backToBack: fc.boolean(),
    minutes: fc.constantFrom(30 as const, 45 as const, 60 as const, 90 as const),
    equipment: fc.record({ gym: fc.boolean(), dumbbells: fc.boolean(), court: fc.boolean(), route: fc.boolean(), mat: fc.boolean() }),
    sport: fc.record({ basketball: fc.boolean(), inSeason: fc.boolean(), learn: fc.boolean() }),
    avoid: fc.subarray(TYPES),
    skip: fc.subarray(['jumping', 'floor', 'running', 'lifting'] as const),
    canRun20: fc.boolean(),
    yogaDay: fc.boolean(),
    adjust: fc.boolean(),
  })
  .map((r) => ({ ...defaultProfile(r.perWeek), ...r, skip: [...r.skip] }) as CoachProfile);

const arbStart = fc.integer({ min: 0, max: 400 }).map((d) => addDays('2025-01-01', d));

const isCali = (i: { kind: string; type?: string }) => i.kind === 'workout' && i.type === 'calisthenics';

/** A built Program with a random subset of items finished and a "today" inside it. */
const arbCase = fc
  .record({
    profile: arbProfile,
    start: arbStart,
    len: fc.constantFrom(12 as const, 26 as const),
    choice: fc.constantFrom('before' as const, 'week1' as const),
    doneBits: fc.array(fc.boolean(), { minLength: 400, maxLength: 400 }),
    todayOffset: fc.integer({ min: -7, max: 26 * 7 }),
  })
  .map(({ profile, start, len, choice, doneBits, todayOffset }) => {
    const built = buildProgram(profile, [], start, len, choice, 'p').weeks;
    let k = 0;
    const weeks: ProgramWeek[] = built.map((w) => ({
      ...w,
      items: w.items.map((i) => ({ ...i, done: i.kind === 'workout' && doneBits[k++ % doneBits.length] ? '2025-01-01' : undefined })),
    }));
    return { profile, weeks, today: addDays(built[0].weekStart, todayOffset) };
  });

describe('planned Calisthenics drills properties', () => {
  // Feature: ai-training-guide, Property 12
  // **Validates: Requirements 15.1, 15.2, 15.5, 15.6, 15.7, 15.8, 15.9**
  it('Property 12: Calisthenics drills follow the plan', () => {
    fc.assert(
      fc.property(arbCase, ({ profile, weeks, today }) => {
        const plans = planCaliDrills(weeks, profile, today);
        expect(planCaliDrills(weeks, profile, today)).toEqual(plans);

        const testDates = new Set<string>();
        const afterHard = new Set<string>();
        for (const w of weeks) {
          for (const i of w.items) {
            const d = dateOf(w.weekStart, i.day);
            if (i.kind === 'test') testDates.add(d);
            if (i.kind === 'workout' && (i.type === 'jump' || i.type === 'hoops')) afterHard.add(addDays(d, 1));
          }
        }
        const canRun = allowedTypes(profile).includes('run');

        for (const w of weeks) {
          for (const i of w.items.filter(isCali)) {
            const p = plans.get(i.id)!;
            expect(p).toBeDefined();
            const date = dateOf(w.weekStart, i.day);
            expect(p.drills[0]).toBe('prep');
            expect(p.drills[p.drills.length - 1]).toBe('recovery');
            const hasRunDrills = p.drills.includes('mmd1') || p.drills.includes('mmd2');
            expect(hasRunDrills).toBe(p.runDrills);
            if (i.variant === 'short' || w.phase === 'taper' || w.phase === 'test') {
              expect(p.conditioning).toBeNull();
              expect(p.runDrills).toBe(false);
              expect(p.drills.some((d) => d === 'cd1' || d === 'cd2' || d === 'cd3')).toBe(false);
            }
            if (w.phase === 'foundation' && p.conditioning) expect(['cd1', 'cd2']).toContain(p.conditioning);
            if (p.conditioning === 'cd3') {
              expect(testDates.has(addDays(date, 1))).toBe(false);
              expect(afterHard.has(date)).toBe(false);
            }
            if (!canRun || testDates.has(addDays(date, 1))) expect(p.runDrills).toBe(false);
          }
        }

        // A missed past item (not done, before today) does not move the rotation: the others plan as if it were absent.
        const missed = weeks.flatMap((w) =>
          w.items.filter(isCali).filter((i) => !i.done && dateOf(w.weekStart, i.day) < today && plans.get(i.id)!.conditioning),
        );
        if (missed.length) {
          const x = missed[0];
          const without = weeks.map((w) => ({ ...w, items: w.items.filter((i) => i.id !== x.id) }));
          const alt = planCaliDrills(without, profile, today);
          for (const [id, p] of alt) expect(plans.get(id)).toEqual(p);
        }
      }),
      { numRuns: 100 },
    );
  });
});
