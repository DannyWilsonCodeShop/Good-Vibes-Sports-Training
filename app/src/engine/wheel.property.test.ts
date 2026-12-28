import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { wheelStep, wheelOffset, wheelSlot } from './wheel';

// Feature: app-update-feedback, Property 22: Wheel position
// **Validates: Requirements 23.1, 23.3**
describe('Property 22: Wheel position', () => {
  const nArb = fc.integer({ min: 2, max: 12 });
  const kArb = fc.integer({ min: -100, max: 100 });

  it('wheelStep stays in range, is reversible, and loops after n steps', () => {
    fc.assert(
      fc.property(
        nArb.chain((n) => fc.tuple(fc.constant(n), fc.integer({ min: 0, max: n - 1 }))),
        kArb,
        ([n, i], k) => {
          const r = wheelStep(i, k, n);
          expect(Number.isInteger(r)).toBe(true);
          expect(r).toBeGreaterThanOrEqual(0);
          expect(r).toBeLessThanOrEqual(n - 1);
          expect(wheelStep(r, -k, n)).toBe(i);
          expect(wheelStep(i, n, n)).toBe(i);
          expect(wheelStep(i, -n, n)).toBe(i);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('wheelOffset values are distinct, include one 0, and stay in range', () => {
    fc.assert(
      fc.property(
        nArb.chain((n) => fc.tuple(fc.constant(n), fc.integer({ min: 0, max: n - 1 }))),
        ([n, c]) => {
          const offs = Array.from({ length: n }, (_, j) => wheelOffset(j, c, n));
          expect(new Set(offs).size).toBe(n);
          expect(offs.filter((o) => o === 0).length).toBe(1);
          for (const o of offs) {
            expect(o).toBeGreaterThanOrEqual(-Math.floor(n / 2));
            expect(o).toBeLessThanOrEqual(Math.ceil(n / 2) - 1);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('for n = 6 only offsets -2..2 are visible, centre has scale 1, scale shrinks with distance', () => {
    const n = 6;
    for (let c = 0; c < n; c++) {
      const visible = Array.from({ length: n }, (_, j) => wheelOffset(j, c, n)).filter(
        (o) => !wheelSlot(o).hidden,
      );
      expect(visible.sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
    }
    expect(wheelSlot(-3).hidden).toBe(true);
    expect(wheelSlot(0).scale).toBe(1);
    expect(wheelSlot(1).scale).toBeLessThan(wheelSlot(0).scale);
    expect(wheelSlot(2).scale).toBeLessThan(wheelSlot(1).scale);
    expect(wheelSlot(-1).scale).toBe(wheelSlot(1).scale);
    expect(wheelSlot(-2).scale).toBe(wheelSlot(2).scale);
  });
});
