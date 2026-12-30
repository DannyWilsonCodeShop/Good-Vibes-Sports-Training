import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { SETUP_STEPS, resumeSetupStep } from './setupSteps';

// The former Coach step order (git: app/src/screens/coachSteps.ts, ALL_COACH_STEPS).
const OLD_COACH_ORDER = [
  'welcome', 'name', 'units', 'weight', 'scoring', 'goals', 'experience', 'days', 'reminders', 'length', 'equipment',
  'sport', 'avoid', 'adjust', 'weekly', 'program', 'note', 'confirm', 'photos', 'voice', 'health', 'spotify', 'summary',
] as const;

const idx = (s: string): number => SETUP_STEPS.indexOf(resumeSetupStep(s));

// Feature: starting-line-redesign, Property 1
// **Validates: Requirements 4.9**
describe('Property 1: old step ids always resume', () => {
  const arbSaved = fc.oneof(
    fc.constantFrom<string | undefined | null>(undefined, null, '', ...OLD_COACH_ORDER, ...SETUP_STEPS, 'run'),
    fc.string(),
    fc.constantFrom('__proto__', 'constructor', 'toString', 'hasOwnProperty'),
  );

  it('always returns a valid Setup step', () => {
    fc.assert(
      fc.property(arbSaved, (saved) => {
        expect(SETUP_STEPS).toContain(resumeSetupStep(saved));
      }),
      { numRuns: 200 },
    );
  });

  it('resumes a new Setup id at itself and anything unknown at the welcome', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const known = (SETUP_STEPS as readonly string[]).includes(s) || (OLD_COACH_ORDER as readonly string[]).includes(s) || s === 'run';
        if (!known) expect(resumeSetupStep(s)).toBe('welcome');
      }),
      { numRuns: 200 },
    );
    for (const s of SETUP_STEPS) expect(resumeSetupStep(s)).toBe(s);
    expect(resumeSetupStep(undefined)).toBe('welcome');
  });

  // Monotonic except for scoring: the old Coach asked scoring 5th, but the Setup deliberately moved it to step 8
  // (after the plan), so 'scoring' maps to a later step than the old steps that followed it. Every other old id keeps order.
  it('keeps the old order for every old step (scoring excepted)', () => {
    const others = OLD_COACH_ORDER.filter((s) => s !== 'scoring');
    fc.assert(
      fc.property(fc.integer({ min: 0, max: others.length - 1 }), fc.integer({ min: 0, max: others.length - 1 }), (a, b) => {
        const [i, j] = a <= b ? [a, b] : [b, a];
        expect(idx(others[i])).toBeLessThanOrEqual(idx(others[j]));
      }),
      { numRuns: 200 },
    );
    expect(resumeSetupStep('scoring')).toBe('scoring');
  });
});
