import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { Session, TrainingType } from './types';
import { upNext, weekDays } from './upnext';

// Feature: app-update-feedback, Property 19: Up next suggestion
// **Validates: Requirements 18.10**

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

// A distinct start time per session keeps the "most recent on a tie" rule unambiguous.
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

function refType(s: Spec): TrainingType {
  return s.openplay ? 'hoops' : s.type;
}

function refUpNext(specs: Spec[], now: Date): TrainingType {
  const today = dayNum(now);
  const counts = new Map<TrainingType, { n: number; latest: number }>();
  for (const s of specs) {
    if (!s.finished) continue;
    const when = startOf(s);
    const d = dayNum(when);
    if (d < today - 27 || d > today || when.getTime() > now.getTime()) continue;
    const t = refType(s);
    const c = counts.get(t) ?? { n: 0, latest: -Infinity };
    c.n++;
    c.latest = Math.max(c.latest, when.getTime());
    counts.set(t, c);
  }
  const types: TrainingType[] = ['strength', 'jump', 'hoops', 'run'];
  let best: TrainingType = 'strength';
  let bn = 0;
  let bl = -Infinity;
  for (const t of types) {
    const c = counts.get(t);
    if (!c) continue;
    if (c.n > bn || (c.n === bn && c.latest > bl)) {
      best = t;
      bn = c.n;
      bl = c.latest;
    }
  }
  return best;
}

describe('Property 19: Up next suggestion', () => {
  it('returns the most-finished type in the 28 days ending on the date, latest on a tie, else strength', () => {
    fc.assert(
      fc.property(specsArb, nowArb, (specs, n) => {
        const now = new Date(2025, 5, 11 + n.offset, 0, n.minutes);
        expect(upNext(build(specs), now)).toBe(refUpNext(specs, now));
      }),
      { numRuns: 300 },
    );
  });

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
