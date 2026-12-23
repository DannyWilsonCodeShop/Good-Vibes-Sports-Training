import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { startOpenPlay, startBreak, endBreak, finish, playMs, breakMs, onBreak } from './openplay';

type Action = 'break' | 'resume' | 'finish' | 'tick';

const scenario = fc.record({
  start: fc.integer({ min: 0, max: 1_000_000_000 }),
  steps: fc.array(
    fc.record({
      dt: fc.integer({ min: 0, max: 600_000 }),
      action: fc.constantFrom<Action>('break', 'resume', 'finish', 'tick'),
    }),
    { maxLength: 30 },
  ),
  probes: fc.array(fc.integer({ min: 0, max: 600_000 }), { minLength: 1, maxLength: 5 }),
});

// Feature: app-update-feedback, Property 14: Open play time excludes breaks
describe('Property 14: Open play time excludes breaks', () => {
  // Validates: Requirements 16.4, 16.5
  it('playMs + breakMs equals elapsed time and playMs only grows while playing', () => {
    fc.assert(
      fc.property(scenario, ({ start, steps, probes }) => {
        let op = startOpenPlay(start);
        let t = start;
        for (const { dt, action } of steps) {
          t += dt;
          if (action === 'break') op = startBreak(op, t);
          else if (action === 'resume') op = endBreak(op, t);
          else if (action === 'finish') op = finish(op, t);

          const stop = op.endedAt ?? t;
          expect(playMs(op, t)).toBeGreaterThanOrEqual(0);
          expect(breakMs(op, t)).toBeGreaterThanOrEqual(0);
          expect(playMs(op, t) + breakMs(op, t)).toBe(stop - start);

          // No action between t1 = t and later probe times.
          let prev = t;
          for (const p of probes) {
            const t2 = prev + p;
            const before = playMs(op, prev);
            const after = playMs(op, t2);
            if (op.endedAt !== undefined || onBreak(op)) {
              expect(after).toBe(before);
              expect(breakMs(op, t2)).toBe(op.endedAt !== undefined ? breakMs(op, prev) : breakMs(op, prev) + (t2 - prev));
            } else {
              expect(after).toBeGreaterThanOrEqual(before);
              expect(after - before).toBe(t2 - prev);
            }
            expect(playMs(op, t2) + breakMs(op, t2)).toBe((op.endedAt ?? t2) - start);
            prev = t2;
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});
