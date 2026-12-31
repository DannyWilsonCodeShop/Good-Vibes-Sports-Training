/** Setup welcome screen text (Requirement 4.2). Pure, so both variants can be tested. */
export const WELCOME_TITLE = "Let's set up your plan";
export const WELCOME_SUB = 'About 3 minutes. Skip anything.';
export const WELCOME_STEPS: readonly string[] = ['Answer 8 quick questions', 'Get a 3 or 6 month plan', 'Take a short Physical Fitness Test', 'Open the app, press Start'];
export const WELCOME_PRIVACY_LINE = 'Your answers and photos stay private.';
export const WELCOME_KEPT_LINE = 'Your saved settings are kept.';
export const WELCOME_BUTTON = 'Get started';
/** The heading. An existing user is greeted by first name when there is one. */
export function welcomeHeading(firstName: string, existing: boolean): string {
  if (!existing) return WELCOME_TITLE;
  const f = firstName.trim();
  return `Welcome back${f ? `, ${f}` : ''}`;
}
