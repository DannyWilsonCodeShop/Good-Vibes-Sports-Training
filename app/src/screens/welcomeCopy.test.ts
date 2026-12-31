import { describe, expect, it } from 'vitest';
import { WELCOME_BUTTON, WELCOME_KEPT_LINE, WELCOME_PRIVACY_LINE, WELCOME_STEPS, WELCOME_SUB, welcomeHeading } from './welcomeCopy';

describe('Setup welcome copy (Requirement 4.2)', () => {
  it('new user heading', () => {
    expect(welcomeHeading('Danny', false)).toBe("Let's set up your plan");
  });
  it('existing user is greeted by first name', () => {
    expect(welcomeHeading(' Danny ', true)).toBe('Welcome back, Danny');
    expect(welcomeHeading('', true)).toBe('Welcome back');
    expect(WELCOME_KEPT_LINE).toBe('Your saved settings are kept.');
  });
  it('has the four steps, the sub line, the privacy line and one button label', () => {
    expect(WELCOME_STEPS).toEqual(['Answer 8 quick questions', 'Get a 3 or 6 month plan', 'Take a short Physical Fitness Test', 'Open the app, press Start']);
    expect(WELCOME_SUB).toBe('About 3 minutes. Skip anything.');
    expect(WELCOME_PRIVACY_LINE).toBe('Your answers and photos stay private.');
    expect(WELCOME_BUTTON).toBe('Get started');
  });
  it('makes no health claims or promised results', () => {
    const all = [welcomeHeading('A', true), welcomeHeading('A', false), WELCOME_SUB, ...WELCOME_STEPS, WELCOME_PRIVACY_LINE, WELCOME_KEPT_LINE].join(' ');
    expect(all).not.toMatch(/\b(guarantee|lose weight|burn|cure|heal|results|transform|injur)/i);
  });
});
