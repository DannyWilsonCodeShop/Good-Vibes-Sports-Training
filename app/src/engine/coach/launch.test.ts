import { describe, expect, it } from 'vitest';
import { COACH_LAUNCH_VERSION, shouldLaunchCoach } from './launch';

describe('shouldLaunchCoach', () => {
  it('launches when the launch version was never seen', () => {
    expect(shouldLaunchCoach({}, undefined)).toBe(true);
  });
  it('launches when an older version was seen (raising the version relaunches)', () => {
    expect(shouldLaunchCoach({ coachLaunch: COACH_LAUNCH_VERSION - 1 }, undefined)).toBe(true);
  });
  it('does not launch once the current version is seen', () => {
    expect(shouldLaunchCoach({ coachLaunch: COACH_LAUNCH_VERSION }, undefined)).toBe(false);
  });
  it('skips users with an active Program', () => {
    expect(shouldLaunchCoach({}, { id: 'p1' })).toBe(false);
  });
});
