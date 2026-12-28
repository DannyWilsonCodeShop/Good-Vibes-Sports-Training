import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { Session, TrainingType } from './types';
import { weekDays } from './upnext';

// Week strip flags.
// **Validates: Requirements 23.4**

interface Spec {
  type: TrainingType;
  offset: number;
  minutes: number;
  finished: boolean;
  openplay: boolean;
}

const specArb = fc.record({
  type: fc.constantFrom<TrainingType>('strength', 'jump', 'hoops', 'run'),
  offset: fc.integer({ min: -60, max: 5 }),
  minutes: fc.integer({ min: 0, max: 719 }), // noon .. 23:59 local
  finished: fc.boolean(),
  openplay: fc.boolean(),
});

const specsArb = fc.array(specArb, { maxLength: 40 }).map((arr) => {
  const seen = new Set<string>();
  return arr.filter((s) => {
    const k = `${s.offset}:${s.minutes}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
});

const nowArb = fc.record({
  offset: fc.integer({ min: -5, max: 5 }),
  minutes: fc.integer({ min: 0, max: 1439 }),
});

function startOf(s: Spec): Date {
  return new Date(2025, 5, 11 + s.offset, 12, s.minutes);
}

function build(specs: Spec[]): Session[] {
  return specs.map((s, i) => {
    const when = startOf(s);
    return {
      id: `s${i}`,
      type: s.type,
      title: s.type,
      startedAt: when.toISOString(),
      finishedAt: s.finished ? new Date(when.getTime() + 1800000).toISOString() : undefined,
      items: [],
      ...(s.openplay ? { mode: 'openplay' as const } : {}),
    } as Session;
  });
}

/** Whole local calendar days since an arbitrary epoch, immune to DST. */
function dayNum(d: Date): number {
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

describe('weekDays property', () => {
  it('weekDays marks Monday-first local days that have a finished session', () => {
    fc.assert(
      fc.property(specsArb, nowArb, (specs, n) => {
        const now = new Date(2025, 5, 11 + n.offset, 0, n.minutes);
        const monday = dayNum(now) - ((now.getDay() + 6) % 7);
        const expected = [0, 1, 2, 3, 4, 5, 6].map((i) =>
          specs.some((s) => s.finished && dayNum(startOf(s)) === monday + i),
        );
        expect(weekDays(build(specs), now)).toEqual(expected);
      }),
      { numRuns: 300 },
    );
  });
});
