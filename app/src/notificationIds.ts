/** Local notification id ranges. Each feature owns one range; ranges must not overlap (see notificationIds.test.ts). */
export interface IdRange {
  first: number;
  count: number;
}
export const REST_ID = 1001;
/** Fitness test reminders. */
export const TEST_REMINDER_RANGE: IdRange = { first: 2000, count: 20 };
/** Workout reminders (14 days). */
export const WORKOUT_REMINDER_RANGE: IdRange = { first: 3000, count: 20 };
/** Interval run alerts. */
export const INTERVAL_RANGE: IdRange = { first: 4000, count: 40 };
/** Interval alerts used ids 2000-2039 before the ranges were split; cancelled once so nothing stale fires. */
export const OLD_INTERVAL_RANGE: IdRange = { first: 2000, count: 40 };
export const ALL_RANGES: Record<string, IdRange> = {
  rest: { first: REST_ID, count: 1 },
  testReminders: TEST_REMINDER_RANGE,
  workoutReminders: WORKOUT_REMINDER_RANGE,
  intervalAlerts: INTERVAL_RANGE,
};
export function idsOf(r: IdRange): number[] {
  return Array.from({ length: r.count }, (_, i) => r.first + i);
}
