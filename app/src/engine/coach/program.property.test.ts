import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { addDays, buildProgram, extraFoundationWeek, phaseFor } from './program';
import { violations } from './rules';
import { defaultProfile, type CoachProfile, type Phase, type PlanType, type Weekday } from './types';

const TYPES: PlanType[] = ['strength', 'jump', 'calisthenics', 'yoga', 'hoops', 'run'];
const LEVELS = ['new', 'some', 'experienced'] as const;
const GOALS = ['strength', 'muscle', 'run', 'sport', 'general', 'mobility', 'habit'] as const;
const ORDER: Phase[] = ['foundation', 'build', 'peak', 'taper', 'test'];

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

const isMonday = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 1;
};

describe('program shape properties', () => {
  // Feature: ai-training-guide, Property 5: Program shape
  it('Property 5: Program shape. Validates: Requirements 4.1, 4.2, 4.3, 4.5', () => {
    fc.assert(
      fc.property(
        arbProfile,
        arbStart,
        fc.constantFrom(12 as const, 26 as const),
        fc.constantFrom('before' as const, 'week1' as const),
        (profile, startDate, len, choice) => {
          const { weeks: all } = buildProgram(profile, [], startDate, len, choice, 'p');
          const weeks = all.filter((w) => w.n >= 1);
          expect(weeks.length).toBe(len);
          expect(weeks.map((w) => w.n)).toEqual(Array.from({ length: len }, (_, i) => i + 1));

          for (let i = 0; i < weeks.length; i++) {
            expect(isMonday(weeks[i].weekStart)).toBe(true);
            if (i > 0) expect(weeks[i].weekStart).toBe(addDays(weeks[i - 1].weekStart, 7));
          }
          expect(weeks[0].weekStart >= startDate).toBe(true);

          const tests = all.flatMap((w) => w.items.filter((i) => i.kind === 'test').map((t) => ({ ...t, n: w.n })));
          const of = (v: string) => tests.filter((t) => t.variant === v);
          expect(of('pre').length).toBe(1);
          expect(of('post').length).toBe(1);
          expect(of('post')[0].n).toBe(len);
          expect(of('mid').length).toBe(len === 26 ? 1 : 0);
          if (len === 26) expect(of('mid')[0].n).toBe(13);

          let prev = 0;
          for (const w of weeks) {
            const idx = ORDER.indexOf(w.phase);
            expect(idx).toBeGreaterThanOrEqual(prev);
            prev = idx;
            expect(w.phase).toBe(phaseFor(w.n, len, extraFoundationWeek(profile)));
          }
          expect(weeks.map((w) => w.phase)).toContain('taper');

          for (const w of all) {
            expect(violations(w)).toEqual([]);
            const workouts = w.items.filter((i) => i.kind === 'workout');
            const cap = w.phase === 'taper' && w.n >= 1 ? Math.ceil(profile.perWeek / 2) : profile.perWeek;
            if (w.n >= 1) expect(workouts.length).toBeLessThanOrEqual(cap);
          }

          // A Monday test in the next week keeps this week's Sunday light.
          for (let i = 0; i + 1 < weeks.length; i++) {
            const nextMonTest = weeks[i + 1].items.some((t) => t.kind === 'test' && t.day === 0);
            if (nextMonTest) {
              expect(weeks[i].items.some((t) => t.kind === 'workout' && t.intensity === 'hard' && t.day === 6)).toBe(false);
            }
          }
          // Taper week: no hard item on the last two days.
          for (const w of weeks.filter((x) => x.phase === 'taper')) {
            expect(w.items.some((t) => t.kind === 'workout' && t.intensity === 'hard' && (t.day === 5 || t.day === 6))).toBe(false);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
