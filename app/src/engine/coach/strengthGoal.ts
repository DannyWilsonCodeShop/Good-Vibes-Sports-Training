/** The Strength training goal a Coach Program implies (Requirement 21.3). Pure, no UI. */
import type { GoalId } from '../weightEngine';
import type { Goal } from './types';

/**
 * "Get stronger" only → the strength goal; "Build muscle" only → the strength & endurance goal
 * (the 8-10 rep range, the app's muscle goal). Both or neither → null (the saved goal is used).
 */
export function coachStrengthGoal(profile: { goals: readonly Goal[] } | null | undefined): GoalId | null {
  if (!profile) return null;
  const s = profile.goals.includes('strength');
  const m = profile.goals.includes('muscle');
  if (s && !m) return 'strength';
  if (m && !s) return 'strengthEndurance';
  return null;
}

/** Wording for the habit goal (Requirement 21.5). */
export const HABIT_GOAL_LABEL = 'Build a consistent habit (workouts up to 30 min)';
export const HABIT_LENGTH_NOTE = 'Your habit goal keeps workouts to 30 minutes.';
export const HABIT_SUMMARY = 'Up to 30 min a workout (habit goal)';
