import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { elapsedMs, flowSeconds, pauseYoga, resumeYoga, skipPose, stepSeconds, stepStart, yogaAt } from './yoga';
import { YOGA_MOVE_SEC, YOGA_SWITCH_SEC, type YogaStep } from '../data/yoga';
import type { YogaState } from './types';

// Feature: app-update-feedback, Property 21: Yoga timeline
// **Validates: Requirements 22.7, 22.10**

const stepArb: fc.Arbitrary<YogaStep> = fc.record({
  pose: fc.constantFrom('yoga-a', 'yoga-b', 'yoga-c'),
  seconds: fc.integer({ min: 1, max: 120 }),
  sides: fc.constantFrom<1 | 2>(1, 2),
});
const flowArb = fc.array(stepArb, { minLength: 1, maxLength: 8 });

/** Phase lengths of one step, computed independently of the engine. */
function phases(st: YogaStep): number[] {
  return st.sides === 2 ? [YOGA_MOVE_SEC, st.seconds, YOGA_SWITCH_SEC, st.seconds] : [YOGA_MOVE_SEC, st.seconds];
}

const RUNS = { numRuns: 200 };

describe('Property 21: Yoga timeline', () => {
  it('phase lengths sum to stepSeconds and flowSeconds; stepStart is the running sum', () => {
    fc.assert(
      fc.property(flowArb, (flow) => {
        let total = 0;
        flow.forEach((st, i) => {
          expect(stepStart(flow, i)).toBe(total);
          const sum = phases(st).reduce((a, b) => a + b, 0);
          expect(sum).toBe(stepSeconds(st));
          total += sum;
        });
        expect(total).toBe(flowSeconds(flow));
      }),
      RUNS,
    );
  });

  it('done exactly when t >= total; left and remaining are ceilings; index is within the flow', () => {
    fc.assert(
      fc.property(flowArb, fc.double({ min: 0, max: 1, noNaN: true }), (flow, f) => {
        const total = flowSeconds(flow);
        const t = f * (total + 50);
        const pos = yogaAt(flow, t);
        expect(pos.phase === 'done').toBe(t >= total);
        if (t >= total) {
          expect(pos.left).toBe(0);
          expect(pos.remaining).toBe(0);
          return;
        }
        // Independent expected phase boundaries.
        let from = 0;
        let found = false;
        for (let i = 0; i < flow.length && !found; i++) {
          for (const len of phases(flow[i])) {
            if (t < from + len) {
              expect(pos.index).toBe(i);
              expect(pos.left).toBe(Math.ceil(from + len - t));
              found = true;
              break;
            }
            from += len;
          }
        }
        expect(found).toBe(true);
        expect(pos.left).toBeGreaterThanOrEqual(1);
        expect(pos.remaining).toBe(Math.ceil(total - t));
      }),
      RUNS,
    );
  });

  it('index never decreases as t increases', () => {
    fc.assert(
      fc.property(flowArb, fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 2, maxLength: 30 }), (flow, fs) => {
        const total = flowSeconds(flow);
        const ts = fs.map((f) => f * (total + 50)).sort((a, b) => a - b);
        let prev = -1;
        for (const t of ts) {
          const { index } = yogaAt(flow, t);
          expect(index).toBeGreaterThanOrEqual(prev);
          prev = index;
        }
      }),
      RUNS,
    );
  });

  type Action = { kind: 'pause' | 'resume' | 'skip' | 'tick'; dt: number };
  const actionArb: fc.Arbitrary<Action> = fc.record({
    kind: fc.constantFrom<Action['kind']>('pause', 'resume', 'skip', 'tick'),
    dt: fc.integer({ min: 0, max: 30_000 }),
  });

  it('elapsedMs never decreases, is constant while paused, and equals wall clock - paused + skipped', () => {
    fc.assert(
      fc.property(flowArb, fc.integer({ min: 0, max: 1_000_000 }), fc.array(actionArb, { maxLength: 30 }), (flow, startedAt, actions) => {
        let y: YogaState = { kind: 'full', startedAt, pausedMs: 0, skippedMs: 0 };
        let now = startedAt;
        let pausedTotal = 0;
        let pausedFrom: number | null = null;
        let skipped = 0;
        let prev = elapsedMs(y, now);
        expect(prev).toBe(0);
        for (const a of actions) {
          now += a.dt;
          const before = elapsedMs(y, now);
          if (a.kind === 'pause') {
            y = pauseYoga(y, now);
            if (pausedFrom === null) pausedFrom = now;
          } else if (a.kind === 'resume') {
            y = resumeYoga(y, now);
            if (pausedFrom !== null) {
              pausedTotal += now - pausedFrom;
              pausedFrom = null;
            }
          } else if (a.kind === 'skip') {
            y = skipPose(y, flow, now);
            const gain = elapsedMs(y, now) - before;
            expect(gain).toBeGreaterThanOrEqual(0);
            skipped += gain;
          }
          const el = elapsedMs(y, now);
          expect(el).toBeGreaterThanOrEqual(prev);
          if (a.kind === 'pause' || a.kind === 'tick' || a.kind === 'resume') {
            // Pause/resume/tick never change elapsed at that instant.
            if (a.kind !== 'resume') expect(el).toBeCloseTo(before, 6);
          }
          const wall = (pausedFrom ?? now) - startedAt;
          expect(el).toBeCloseTo(Math.max(0, wall - pausedTotal + skipped), 6);
          if (pausedFrom !== null) {
            // Constant while paused, however much time passes.
            expect(elapsedMs(y, now + 123_456)).toBeCloseTo(el, 6);
          }
          prev = el;
        }
      }),
      RUNS,
    );
  });
});
