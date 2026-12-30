import { describe, expect, it } from 'vitest';
import { coachStrengthGoal, HABIT_GOAL_LABEL, HABIT_LENGTH_NOTE, HABIT_SUMMARY } from './strengthGoal';

describe('coachStrengthGoal', () => {
  it('strength only gives the strength goal', () => {
    expect(coachStrengthGoal({ goals: ['strength'] })).toBe('strength');
    expect(coachStrengthGoal({ goals: ['strength', 'run'] })).toBe('strength');
  });
  it('muscle only gives the muscle goal (8-10 reps)', () => {
    expect(coachStrengthGoal({ goals: ['muscle'] })).toBe('strengthEndurance');
    expect(coachStrengthGoal({ goals: ['sport', 'muscle'] })).toBe('strengthEndurance');
  });
  it('both, neither or no profile leave the saved goal alone', () => {
    expect(coachStrengthGoal({ goals: ['strength', 'muscle'] })).toBeNull();
    expect(coachStrengthGoal({ goals: ['general'] })).toBeNull();
    expect(coachStrengthGoal(null)).toBeNull();
  });
  it('habit wording', () => {
    expect(HABIT_GOAL_LABEL).toBe('Build a consistent habit (workouts up to 30 min)');
    expect(HABIT_LENGTH_NOTE).toBe('Your habit goal keeps workouts to 30 minutes.');
    expect(HABIT_SUMMARY).toBe('Up to 30 min a workout (habit goal)');
  });
});
