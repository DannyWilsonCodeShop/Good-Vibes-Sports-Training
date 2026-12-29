import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { CALI_DEFAULT_REPS, CALI_DRILLS, type DrillId } from '../data/calisthenics';
import { buildCalisthenicsSession, defaultDrills, nextConditioning, orderDrills } from './calisthenics';
import type { Session } from './types';

// Feature: app-update-feedback, Property 20: Calisthenics session builder
// **Validates: Requirements 21.3, 21.4, 21.5**

const ALL: DrillId[] = ['prep', 'hsd', 'mmd1', 'mmd2', 'cd1', 'cd2', 'cd3', 'recovery'];
const CD: DrillId[] = ['cd1', 'cd2', 'cd3'];

/** Non-empty selections: permutations of subsets, and arrays with duplicates. */
const selectionArb: fc.Arbitrary<DrillId[]> = fc.oneof(
  fc.shuffledSubarray(ALL, { minLength: 1 }).chain((s) => fc.shuffledSubarray(s, { minLength: s.length, maxLength: s.length })),
  fc.array(fc.constantFrom(...ALL), { minLength: 1, maxLength: 12 }),
);

describe('Property 20: Calisthenics session builder', () => {
  it('contains exactly the selected drills exercises once each, in canonical order, starting at 5 reps', () => {
    fc.assert(
      fc.property(selectionArb, (sel) => {
        const s = buildCalisthenicsSession(sel, 'id', new Date(0));
        const chosen = new Set(sel);
        const expected = CALI_DRILLS.filter((d) => chosen.has(d.id)).flatMap((d) => d.exercises.map((e) => e.key));
        expect(s.items.map((i) => i.key)).toEqual(expected);
        expect(new Set(s.items.map((i) => i.key)).size).toBe(s.items.length);
        expect(orderDrills(sel)).toEqual(ALL.filter((d) => chosen.has(d)));
        expect(s.type).toBe('calisthenics');
        expect(CALI_DEFAULT_REPS).toBe(5);
        for (const it of s.items) {
          const check = it.key.endsWith('~recovery') || it.key.startsWith('mmd');
          expect(it.tracking).toBe(check ? 'check' : 'bodyweight');
          expect(it.sets).toEqual([]);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('nextConditioning returns the drill after the latest finished one with a conditioning drill, cycling cd1, cd2, cd3', () => {
    const historyArb = fc.array(
      fc.record({ sel: fc.shuffledSubarray(ALL), minute: fc.integer({ min: 0, max: 100000 }), finished: fc.boolean() }),
      { maxLength: 12 },
    ).map((arr) => arr.filter((a, i) => arr.findIndex((b) => b.minute === a.minute) === i)); // unique start times
    fc.assert(
      fc.property(historyArb, (hist) => {
        const sessions: Session[] = hist.map((h, i) => {
          const s = buildCalisthenicsSession(h.sel, `s${i}`, new Date(Date.UTC(2024, 0, 1) + h.minute * 60000));
          if (h.finished) s.finishedAt = new Date(Date.parse(s.startedAt) + 600000).toISOString();
          return s;
        });
        let expected: DrillId = 'cd1';
        const candidates = hist
          .filter((h) => h.finished && h.sel.some((d) => CD.includes(d)))
          .sort((a, b) => b.minute - a.minute);
        if (candidates.length) {
          const used = CD.filter((d) => candidates[0].sel.includes(d));
          expected = CD[(CD.indexOf(used[used.length - 1]) + 1) % 3];
        }
        expect(nextConditioning(sessions)).toBe(expected);
        expect(defaultDrills(sessions)).toEqual(['prep', expected, 'recovery']);
      }),
      { numRuns: 200 },
    );
  });
});
