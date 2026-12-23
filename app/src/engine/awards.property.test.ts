import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { BADGES, dayStreak, earnedBadges, newBadges } from './awards';
import type { Session, TrainingType } from './types';

const noon = (off: number, hour = 12) => new Date(2025, 0, 1 + off, hour);
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const FAR = new Date(2040, 0, 1);

let n = 0;
const mk = (start: Date, extra: Partial<Session> = {}): Session => ({
  id: `p${n++}`,
  type: 'strength',
  title: 'Workout',
  startedAt: start.toISOString(),
  finishedAt: start.toISOString(),
  durationSec: 3600,
  items: [],
  ...extra,
});

const TYPES: TrainingType[] = ['strength', 'jump', 'hoops', 'run'];
const coolItem = {
  key: 'rear-lunge~cool',
  name: 'n',
  group: 'Cool down',
  tracking: 'check' as const,
  targetSets: 1,
  sets: [{ weight: 0, reps: 1, at: '2025-01-01T12:00:00.000Z' }],
  activeSec: 0,
};

describe('awards properties', () => {
  // Feature: app-update-feedback, Property 15: Day streak matches a brute-force count
  it('Property 15: day streak matches a brute-force count', () => {
    /** **Validates: Requirements 17.1, 17.2** */
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 120 }), { maxLength: 80 }), fc.integer({ min: 0, max: 130 }), (offs, nowOff) => {
        const sessions = offs.map((o) => mk(noon(o)));
        const now = noon(nowOff, 15);
        const set = new Set(offs);
        let cur = nowOff;
        if (!set.has(cur)) cur--;
        let current = 0;
        while (set.has(cur)) {
          current++;
          cur--;
        }
        let best = 0;
        for (const o of set) {
          if (set.has(o - 1)) continue; // run start
          let len = 0;
          while (set.has(o + len)) len++;
          best = Math.max(best, len);
        }
        const r = dayStreak(sessions, now);
        expect(r.current).toBe(current);
        expect(r.best).toBe(Math.max(best, current));
        expect(r.best).toBeGreaterThanOrEqual(r.current);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: app-update-feedback, Property 16: Badges are never lost
  it('Property 16: badges are never lost', () => {
    /** **Validates: Requirements 17.3, 17.5** */
    const sessionArb = fc.record({
      off: fc.integer({ min: 0, max: 200 }),
      hour: fc.integer({ min: 0, max: 23 }),
      type: fc.constantFrom(...TYPES),
      finished: fc.boolean(),
      cool: fc.boolean(),
    });
    fc.assert(
      fc.property(
        fc.array(sessionArb, { maxLength: 40 }),
        fc.record({ gap: fc.integer({ min: 1, max: 60 }), hour: fc.integer({ min: 0, max: 23 }), type: fc.constantFrom(...TYPES), cool: fc.boolean() }),
        (hist, extra) => {
          const before = hist.map((h) => mk(noon(h.off, h.hour), { type: h.type, items: h.cool ? [coolItem] : [], finishedAt: h.finished ? noon(h.off, h.hour).toISOString() : undefined }));
          const last = Math.max(-1, ...hist.map((h) => h.off)) + extra.gap;
          const added = mk(noon(last, extra.hour), { type: extra.type, items: extra.cool ? [coolItem] : [] });
          const a = earnedBadges(before, [], [], 'lb', FAR);
          const b = earnedBadges([...before, added], [], [], 'lb', FAR);
          for (const [id, date] of a) expect(b.get(id)).toBe(date);
          const diff = [...b.keys()].filter((id) => !a.has(id)).sort();
          expect(newBadges(a, b).sort()).toEqual(diff);
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: app-update-feedback, Property 17: Badge thresholds
  it('Property 17: workout-count badges are earned at their thresholds', () => {
    /** **Validates: Requirements 17.4 (workout counts), 17.5** */
    const thresholds = [1, 10, 25, 50, 100, 250];
    for (const t of thresholds) expect(BADGES.some((x) => x.id === `workouts-${t}`)).toBe(true);
    const sessionArb = fc.record({ off: fc.integer({ min: 0, max: 300 }), finished: fc.boolean() });
    fc.assert(
      fc.property(fc.array(sessionArb, { maxLength: 60 }), (hist) => {
        const sessions = hist.map((h) => mk(noon(h.off), { finishedAt: h.finished ? noon(h.off).toISOString() : undefined }));
        const earned = earnedBadges(sessions, [], [], 'lb', FAR);
        const finishedOffs = hist.filter((h) => h.finished).map((h) => h.off).sort((x, y) => x - y);
        for (const t of thresholds) {
          const got = earned.get(`workouts-${t}`);
          if (finishedOffs.length >= t) expect(got).toBe(isoDay(noon(finishedOffs[t - 1])));
          else expect(got).toBeUndefined();
        }
      }),
      { numRuns: 200 },
    );
  });

  it('Property 17 (fixed example): 100 and 250 workouts', () => {
    /** **Validates: Requirements 17.4** */
    const sessions = Array.from({ length: 250 }, (_, i) => mk(noon(i)));
    const e = earnedBadges(sessions, [], [], 'lb', FAR);
    expect(e.get('workouts-100')).toBe(isoDay(noon(99)));
    expect(e.get('workouts-250')).toBe(isoDay(noon(249)));
    const e99 = earnedBadges(sessions.slice(0, 99), [], [], 'lb', FAR);
    expect(e99.has('workouts-100')).toBe(false);
  });
});
