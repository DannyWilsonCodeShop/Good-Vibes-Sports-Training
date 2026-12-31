import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays } from '../engine/coach/program';
import { defaultProfile, type Weekday } from '../engine/coach/types';
import { buildSetupPlan } from './setupSteps';

describe('new Setup Physical Fitness Test milestones property', () => {
  // Feature: starting-line-redesign, Property 3: New Setup milestone schedule
  // **Validates: Requirements 9.3, 9.4**
  it('always puts one Pre-test before week 1, one Post-test at the end, and only 26-week plans get a week-13 Benchmark', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(3 as const, 6 as const),
        fc.integer({ min: 1, max: 7 }),
        fc.subarray([0, 1, 2, 3, 4, 5, 6] as Weekday[], { minLength: 1 }),
        fc.integer({ min: 0, max: 730 }),
        (months, perWeek, days, startOffset) => {
          const startDate = addDays('2026-01-01', startOffset);
          const profile = {
            ...defaultProfile(perWeek),
            days,
            equipment: { gym: true, dumbbells: true, court: true, route: true, mat: true },
          };
          const { program, weeks } = buildSetupPlan({
            profile,
            perWeek,
            history: [],
            startDate,
            months,
            id: 'property-program',
            now: `${startDate}T12:00:00.000Z`,
          });

          expect(program.testChoice).toBe('before');
          const milestones = weeks.flatMap((week) =>
            week.items.filter((item) => item.kind === 'test').map((item) => ({ week: week.n, day: item.day, variant: item.variant })),
          );
          expect(milestones.filter((item) => item.variant === 'pre')).toHaveLength(1);
          expect(milestones.filter((item) => item.variant === 'post')).toEqual([
            expect.objectContaining({ week: program.weeks, variant: 'post' }),
          ]);
          const pre = milestones.find((item) => item.variant === 'pre')!;
          const preWeek = weeks.find((week) => week.n === pre.week)!;
          expect(pre.week).toBe(0);
          expect(addDays(preWeek.weekStart, pre.day) < program.firstWeekStart).toBe(true);

          const benchmarks = milestones.filter((item) => item.variant === 'mid');
          if (program.weeks === 26) expect(benchmarks).toEqual([expect.objectContaining({ week: 13 })]);
          else expect(benchmarks).toEqual([]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
