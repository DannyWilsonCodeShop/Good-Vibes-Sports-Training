import { describe, expect, it } from 'vitest';
import { WELCOME_BUTTON, WELCOME_KEPT_LINE, WELCOME_PRIVACY_LINE, WELCOME_SKIP_LINE, WELCOME_STEPS, welcomeMessage } from './welcomeCopy';

describe('Coach welcome copy (Requirement 22)', () => {
  it('new user message', () => {
    expect(welcomeMessage('Danny', false)).toBe("Welcome to VYBE. I'm your coach. Here's what we'll do together.");
  });
  it('existing user is greeted by first name', () => {
    expect(welcomeMessage(' Danny ', true)).toBe("Welcome back, Danny. I'm your coach. Here's what we'll do together.");
    expect(welcomeMessage('', true)).toBe("Welcome back. I'm your coach. Here's what we'll do together.");
    expect(WELCOME_KEPT_LINE).toBe('Your saved settings are kept.');
  });
  it('has four steps, the skip and privacy lines and one button label', () => {
    expect(WELCOME_STEPS).toHaveLength(4);
    expect(WELCOME_SKIP_LINE).toContain('skip any question');
    expect(WELCOME_PRIVACY_LINE).toContain('stay private');
    expect(WELCOME_BUTTON).toBe("Let's get started");
  });
  it('makes no health claims or promised results', () => {
    const all = [welcomeMessage('A', true), welcomeMessage('A', false), ...WELCOME_STEPS, WELCOME_SKIP_LINE, WELCOME_PRIVACY_LINE, WELCOME_KEPT_LINE].join(' ');
    expect(all).not.toMatch(/\b(guarantee|lose weight|burn|cure|heal|results|transform|injur)/i);
  });
});
