import { describe, expect, it } from 'vitest';
import { ALL_RANGES, idsOf, INTERVAL_RANGE, OLD_INTERVAL_RANGE, TEST_REMINDER_RANGE } from './notificationIds';

describe('notification id ranges', () => {
  it('are disjoint', () => {
    const all = Object.values(ALL_RANGES).flatMap(idsOf);
    expect(new Set(all).size).toBe(all.length);
  });
  it('keep the workout reminder range at 3000-3019', () => {
    expect(idsOf(ALL_RANGES.workoutReminders)).toEqual(Array.from({ length: 20 }, (_, i) => 3000 + i));
  });
  it('the old interval range overlaps only the test reminder range, not the new interval range', () => {
    const old = new Set(idsOf(OLD_INTERVAL_RANGE));
    expect(idsOf(INTERVAL_RANGE).some((id) => old.has(id))).toBe(false);
    expect(idsOf(TEST_REMINDER_RANGE).some((id) => old.has(id))).toBe(true);
  });
});
