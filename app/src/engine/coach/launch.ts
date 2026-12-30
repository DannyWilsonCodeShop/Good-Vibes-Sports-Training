/**
 * One-time Coach launch (Requirement 13). Every signed-in user sees the Coach once per launch version,
 * before Home. Raise COACH_LAUNCH_VERSION to show it to everyone again.
 */
export const COACH_LAUNCH_VERSION = 1;

/** True when the Coach should open before Home: the launch is not seen yet and the user has no active Program. */
export function shouldLaunchCoach(settings: { coachLaunch?: number }, program: unknown): boolean {
  if (program) return false;
  return settings.coachLaunch !== COACH_LAUNCH_VERSION;
}
