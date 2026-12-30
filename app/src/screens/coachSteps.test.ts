import { describe, expect, it } from 'vitest';
import {
  ALL_COACH_STEPS,
  aiFailureText,
  mondayOf,
  nextCoachStep,
  prevCoachStep,
  resumeCoachStep,
  visibleCoachSteps,
} from './coachSteps';

const base = { native: false, existing: false, hasNote: false };

describe('coach steps', () => {
  it('keeps the Requirement 1.2 order and hides optional steps', () => {
    const s = visibleCoachSteps(base);
    expect(s.slice(0, 6)).toEqual(['welcome', 'name', 'units', 'weight', 'scoring', 'goals']);
    expect(s).not.toContain('health');
    expect(s).not.toContain('confirm');
    expect(s[s.length - 1]).toBe('summary');
    expect(s.indexOf('program')).toBeLessThan(s.indexOf('note'));
    expect(s.indexOf('note')).toBeLessThan(s.indexOf('photos'));
    expect(s.indexOf('photos')).toBeLessThan(s.indexOf('voice'));
  });
  it('shows Health on iPhone and confirm only with a note', () => {
    const s = visibleCoachSteps({ ...base, native: true, hasNote: true });
    expect(s).toContain('health');
    expect(s.indexOf('confirm')).toBe(s.indexOf('note') + 1);
    expect(visibleCoachSteps({ native: true, existing: false, hasNote: true })).toHaveLength(ALL_COACH_STEPS.length);
  });
  it('skips name, units and audio steps for existing users', () => {
    const s = visibleCoachSteps({ native: true, existing: true, hasNote: false });
    for (const x of ['name', 'units', 'voice', 'health', 'spotify'] as const) expect(s).not.toContain(x);
    expect(s[0]).toBe('welcome');
  });
  it('moves forward and back, stopping at the ends', () => {
    const s = visibleCoachSteps(base);
    expect(nextCoachStep(s, 'welcome')).toBe('name');
    expect(nextCoachStep(s, 'summary')).toBeNull();
    expect(prevCoachStep(s, 'welcome')).toBeNull();
    expect(prevCoachStep(s, 'name')).toBe('welcome');
    expect(nextCoachStep(s, 'confirm')).toBe('welcome');
  });
  it('resumes at the saved step, the free-text step for confirm, or the first', () => {
    const s = visibleCoachSteps({ ...base, hasNote: true });
    expect(resumeCoachStep(s, 'days')).toBe('days');
    expect(resumeCoachStep(s, 'confirm')).toBe('note');
    expect(resumeCoachStep(s, undefined)).toBe('welcome');
    expect(resumeCoachStep(s, 'nope')).toBe('welcome');
    expect(resumeCoachStep(visibleCoachSteps({ ...base, existing: true }), 'name')).toBe('welcome');
  });
  it('has no yoga-day step, and a saved removed step resumes at the next one', () => {
    const s = visibleCoachSteps(base);
    expect(ALL_COACH_STEPS as string[]).not.toContain('run');
    expect(s.indexOf('adjust')).toBe(s.indexOf('avoid') + 1);
    expect(resumeCoachStep(s, 'run')).toBe('adjust');
  });
  it('asks about reminders right after the training days', () => {
    for (const o of [base, { native: true, existing: true, hasNote: false }]) {
      const s = visibleCoachSteps(o);
      expect(s.indexOf('reminders')).toBe(s.indexOf('days') + 1);
      expect(nextCoachStep(s, 'days')).toBe('reminders');
      expect(resumeCoachStep(s, 'reminders')).toBe('reminders');
    }
  });
  it('finds the Monday of a date', () => {
    expect(mondayOf('2026-01-05')).toBe('2026-01-05');
    expect(mondayOf('2026-01-11')).toBe('2026-01-05');
    expect(mondayOf('2026-01-07')).toBe('2026-01-05');
  });
  it('gives a reason for every AI failure', () => {
    expect(aiFailureText('limit')).toMatch(/paused/);
    expect(aiFailureText(null)).toMatch(/anything to add/);
  });
});
