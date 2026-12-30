import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { finishedIntervals, intervalPlanFor, planSec, positionAt, segments, totalMs } from './intervals';
import type { Phase } from './coach/types';

const phase = fc.constantFrom<Phase>('foundation', 'build', 'peak', 'taper', 'test');
const inputs = fc.record({
  phase,
  week: fc.integer({ min: 1, max: 16 }),
  phaseWeeks: fc.integer({ min: 1, max: 16 }),
  minutes: fc.integer({ min: 0, max: 120 }),
});

// Feature: ai-training-guide, Property 13: Interval plans and timing
// **Validates: Requirements 17.2, 17.3, 17.8**
describe('Property 13: Interval plans and timing', () => {
  it('plan has 4 to 8 sprints that fit the minutes when 4 sprints fit, and is deterministic', () => {
    fc.assert(
      fc.property(inputs, ({ phase, week, phaseWeeks, minutes }) => {
        const plan = intervalPlanFor(phase, week, phaseWeeks, minutes);
        expect(plan).toEqual(intervalPlanFor(phase, week, phaseWeeks, minutes));
        expect(plan.sprints).toBeGreaterThanOrEqual(4);
        expect(plan.sprints).toBeLessThanOrEqual(8);
        if (planSec({ ...plan, sprints: 4 }) <= minutes * 60) expect(planSec(plan)).toBeLessThanOrEqual(minutes * 60);
      }),
      { numRuns: 200 },
    );
  });

  it('segments run warm-up, alternating sprint and rest, cool-down, and sum to planSec', () => {
    fc.assert(
      fc.property(inputs, ({ phase, week, phaseWeeks, minutes }) => {
        const plan = intervalPlanFor(phase, week, phaseWeeks, minutes);
        const segs = segments(plan);
        expect(segs[0].kind).toBe('warmup');
        expect(segs[segs.length - 1].kind).toBe('cooldown');
        const mid = segs.slice(1, -1);
        expect(mid).toHaveLength(plan.sprints * 2 - 1);
        mid.forEach((s, i) => expect(s.kind).toBe(i % 2 === 0 ? 'sprint' : 'rest'));
        expect(mid[mid.length - 1].kind).toBe('sprint');
        expect(segs.reduce((n, s) => n + s.sec, 0)).toBe(planSec(plan));
      }),
      { numRuns: 200 },
    );
  });

  it('positionAt returns the containing segment and never a negative time left', () => {
    fc.assert(
      fc.property(inputs, fc.integer({ min: -10_000, max: 6_000_000 }), ({ phase, week, phaseWeeks, minutes }, elapsed) => {
        const segs = segments(intervalPlanFor(phase, week, phaseWeeks, minutes));
        const p = positionAt(segs, elapsed);
        expect(p.leftMs).toBeGreaterThanOrEqual(0);
        expect(p.totalLeftMs).toBeGreaterThanOrEqual(0);
        const t = Math.max(0, elapsed);
        if (t >= totalMs(segs)) {
          expect(p.done).toBe(true);
        } else {
          const start = segs.slice(0, p.index).reduce((n, s) => n + s.sec * 1000, 0);
          expect(p.segment).toBe(segs[p.index]);
          expect(start).toBeLessThanOrEqual(t);
          expect(t).toBeLessThan(start + p.segment.sec * 1000);
          expect(p.leftMs).toBe(start + p.segment.sec * 1000 - t);
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe('finishedIntervals', () => {
  it('saves plan and completedSprints and drops skipMs', () => {
    const plan = intervalPlanFor('build', 1, 4, 60);
    const out = finishedIntervals({ plan, skipMs: 5000 }, planSec(plan));
    expect(out).toEqual({ plan, completedSprints: plan.sprints });
    expect('skipMs' in out).toBe(false);
  });
  it('counts skipped time toward completed sprints', () => {
    const plan = intervalPlanFor('foundation', 1, 4, 60);
    expect(finishedIntervals({ plan, skipMs: 330_000 }, 0).completedSprints).toBe(1);
    expect(finishedIntervals({ plan }, 0).completedSprints).toBe(0);
  });
});
