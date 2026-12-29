import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { allWeeklyStats, BADGES, dayStreak, earnedBadges, goalStreak, weekStreak } from './awards';
import { nextBadge } from './dashboard';
import type { Session, TrainingType } from './types';

const TYPES: TrainingType[] = ['strength', 'jump', 'hoops', 'run', 'calisthenics', 'yoga'];
const GROUPS = ['Workouts', 'Day streak', 'Week streak', 'Weekly goal'];
const NOW = new Date(2027, 5, 15, 18);

const noon = (daysBack: number) => new Date(2027, 5, 15 - daysBack, 12);
let n = 0;
const mk = (type: TrainingType, daysBack: number, finished: boolean): Session => {
  const start = noon(daysBack);
  return {
    id: `p${n++}`,
    type,
    title: 'W',
    startedAt: start.toISOString(),
    finishedAt: finished ? new Date(start.getTime() + 1800_000).toISOString() : undefined,
    durationSec: 1800,
    items: [],
  };
};

/** Independent reference for Property 23. */
function check(sessions: Session[], goal: number, now: Date) {
  const got = nextBadge(sessions, [], [], 'lb', now, goal);
  const earned = earnedBadges(sessions, [], [], 'lb', now, goal);
  const cur: Record<string, number> = {
    Workouts: sessions.filter((s) => s.finishedAt && new Date(s.startedAt) <= now).length,
    'Day streak': dayStreak(sessions, now).current,
    'Week streak': weekStreak(sessions, now).current,
    'Weekly goal': goalStreak(allWeeklyStats(sessions, goal, now)).current,
  };
  const candidates = BADGES.filter((x) => GROUPS.includes(x.group) && !earned.has(x.id));
  const rem = (id: string, group: string) => Number(id.split('-')[1]) - cur[group];
  if (candidates.length === 0) {
    expect(got).toBeNull();
    return;
  }
  expect(got).not.toBeNull();
  const g = got!;
  expect(GROUPS).toContain(g.badge.group);
  expect(earned.has(g.badge.id)).toBe(false);
  expect(g.remaining).toBeGreaterThanOrEqual(1);
  expect(g.remaining).toBe(rem(g.badge.id, g.badge.group));
  for (const c of candidates) expect(g.remaining).toBeLessThanOrEqual(rem(c.id, c.group));
}

const sessionArb = fc.record({
  type: fc.constantFrom(...TYPES),
  daysBack: fc.integer({ min: 0, max: 200 }),
  finished: fc.boolean(),
});

describe('nextBadge properties', () => {
  // Feature: app-update-feedback, Property 23: Next badge
  // **Validates: Requirements 26.5**
  it('Property 23: returns the unearned badge with the fewest left, null only when all are earned', () => {
    fc.assert(
      fc.property(fc.array(sessionArb, { maxLength: 60 }), fc.integer({ min: 1, max: 7 }), (specs, goal) => {
        check(specs.map((s) => mk(s.type, s.daysBack, s.finished)), goal, NOW);
      }),
      { numRuns: 150 },
    );
  });

  it('Property 23: dense histories (long streaks, many workouts) match the reference', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 120 }),
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: 1, max: 7 }),
        (span, perDay, goal) => {
          const list: Session[] = [];
          for (let d = 0; d <= span; d++) for (let k = 0; k < perDay; k++) list.push(mk(TYPES[(d + k) % 6], d, true));
          check(list, goal, NOW);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Property 23: null when every badge in the four groups is earned', () => {
    const list: Session[] = [];
    for (let d = 0; d < 400; d++) for (let k = 0; k < 2; k++) list.push(mk(TYPES[(d + k) % 6], d, true));
    expect(nextBadge(list, [], [], 'lb', NOW, 1)).toBeNull();
    check(list, 1, NOW);
  });
});
