/** Coach welcome screen text (Requirement 22). Pure, so both variants can be tested. */

export const WELCOME_STEPS: readonly string[] = [
  'A few questions about you, your time and your gear (about 3 minutes)',
  'Your 3-month or 6-month plan, built from your answers',
  'A fitness test at the start and the end, so you can compare',
  'Each day, your next workout is ready when you open the app',
];

export const WELCOME_SKIP_LINE = 'You can skip any question and change your answers later in Settings.';
export const WELCOME_PRIVACY_LINE = 'Your answers and photos stay private in your account.';
export const WELCOME_KEPT_LINE = 'Your saved settings are kept.';
export const WELCOME_BUTTON = "Let's get started";

/** The coach message. An existing user is greeted by first name when there is one. */
export function welcomeMessage(firstName: string, existing: boolean): string {
  const f = firstName.trim();
  return existing
    ? `Welcome back${f ? `, ${f}` : ''}. I'm your coach. Here's what we'll do together.`
    : "Welcome to VYBE. I'm your coach. Here's what we'll do together.";
}
