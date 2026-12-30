import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { pushupPoints, situpPoints, runPoints, scoreTest, formatRun, parseRun } from './testScore';
import { AGE_GROUPS } from './coach/types';

// Feature: ai-training-guide, Property 8: Fitness test scoring
// **Validates: Requirements 7.5, 7.6**

const ageGroup = fc.constantFrom(...AGE_GROUPS);
const sex = fc.constantFrom('male' as const, 'female' as const);
const reps = fc.integer({ min: 0, max: 150 });
const repPair = fc.tuple(reps, reps).map(([a, b]) => (a <= b ? [a, b] : [b, a]));
const secs = fc.integer({ min: 600, max: 2400 });
const secPair = fc.tuple(secs, secs).map(([a, b]) => (a <= b ? [a, b] : [b, a]));
const raw = fc.record({
  pushups: fc.option(reps, { nil: null }),
  situps: fc.option(reps, { nil: null }),
  runSeconds: fc.option(secs, { nil: null }),
});
const cfg = { numRuns: 100 };
const inRange = (n: number) => n >= 0 && n <= 100;

describe('Property 8: Fitness test scoring', () => {
  it('each event scores between 0 and 100', () => {
    fc.assert(
      fc.property(ageGroup, sex, reps, secs, (g, s, r, t) => {
        expect(inRange(pushupPoints(r, g, s))).toBe(true);
        expect(inRange(situpPoints(r, g, s))).toBe(true);
        expect(inRange(runPoints(t, g, s))).toBe(true);
      }),
      cfg,
    );
  });

  it('more reps never score fewer points', () => {
    fc.assert(
      fc.property(ageGroup, sex, repPair, (g, s, [r1, r2]) => {
        expect(pushupPoints(r2, g, s)).toBeGreaterThanOrEqual(pushupPoints(r1, g, s));
        expect(situpPoints(r2, g, s)).toBeGreaterThanOrEqual(situpPoints(r1, g, s));
      }),
      cfg,
    );
  });

  it('a faster run never scores fewer points', () => {
    fc.assert(
      fc.property(ageGroup, sex, secPair, (g, s, [t1, t2]) => {
        expect(runPoints(t1, g, s)).toBeGreaterThanOrEqual(runPoints(t2, g, s));
      }),
      cfg,
    );
  });

  it('total equals the sum of the three events and scoreTest is null when skipped', () => {
    fc.assert(
      fc.property(ageGroup, sex, raw, (g, s, r) => {
        const sc = scoreTest(r, { ageGroup: g, sex: s });
        expect(sc).not.toBeNull();
        expect(sc!.total).toBe(sc!.pushups + sc!.situps + sc!.run);
        expect(scoreTest(r, null)).toBeNull();
      }),
      cfg,
    );
  });

  it('parseRun(formatRun(s)) === s for whole seconds 0..5999', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5999 }), (s) => {
        expect(parseRun(formatRun(s))).toBe(s);
      }),
      cfg,
    );
  });
});
