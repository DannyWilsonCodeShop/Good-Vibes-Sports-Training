import { describe, expect, it } from 'vitest';
import { ALL_STEPS, nextStep, prevStep, resumeStep, visibleSteps } from './wizardSteps';

describe('setup wizard steps', () => {
  it('hides Apple Health off iPhone', () => {
    expect(visibleSteps(ALL_STEPS, false)).not.toContain('health');
    expect(visibleSteps(ALL_STEPS, true)).toContain('health');
  });
  it('moves forward and back, stopping at the ends', () => {
    const s = visibleSteps(ALL_STEPS, false);
    expect(nextStep(s, 'voice')).toBe('spotify');
    expect(nextStep(s, 'done')).toBeNull();
    expect(prevStep(s, 'name')).toBeNull();
    expect(prevStep(s, 'spotify')).toBe('voice');
  });
  it('name-only list ends after the name step', () => {
    expect(nextStep(['name'], 'name')).toBeNull();
  });
  it('resumes at the saved step or the first', () => {
    expect(resumeStep(ALL_STEPS, 'weekly')).toBe('weekly');
    expect(resumeStep(['name'], 'weekly')).toBe('name');
    expect(resumeStep(ALL_STEPS, undefined)).toBe('name');
  });
});
