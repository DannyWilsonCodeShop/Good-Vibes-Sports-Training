import { describe, expect, it } from 'vitest';
import { guardExplanation, numbersIn, validateIntake, wordCount } from './coach-shared';

describe('validateIntake', () => {
  it('keeps allowed values and drops the rest', () => {
    const out = validateIntake({
      goals: ['run', 'run', 'bogus'],
      level: { lifting: 'new', running: 'expert', yoga: 'some' },
      days: [0, 2, 2, 7, '3'],
      minutes: 45,
      equipment: { gym: true, dumbbells: 'yes', rocket: true },
      skip: ['floor', 'swimming'],
      avoid: ['hoops', 'x'],
      canRun20: true,
      evil: 1,
    });
    expect(out).toEqual({
      goals: ['run'],
      level: { lifting: 'new', yoga: 'some' },
      days: [0, 2],
      minutes: 45,
      equipment: { gym: true },
      skip: ['floor'],
      avoid: ['hoops'],
      canRun20: true,
    });
  });
  it('returns {} for garbage and never throws', () => {
    for (const g of [null, undefined, 5, 'x', [], [1], { goals: 'run' }, { minutes: 50 }]) {
      expect(validateIntake(g)).toEqual({});
    }
  });
  it('allows at most two goals', () => {
    expect(validateIntake({ goals: ['run', 'strength', 'muscle'] }).goals).toEqual(['run', 'strength']);
  });
  it('trims and truncates the note', () => {
    expect(validateIntake({ note: '  hi  ' }).note).toBe('hi');
    expect(validateIntake({ note: 'a'.repeat(900) }).note).toHaveLength(500);
  });
});

describe('guardExplanation', () => {
  const facts = { numbers: [12, 3] };
  const fb = 'fallback';
  it('passes ok text', () => {
    expect(guardExplanation('You train 3 days a week for 12 weeks.', facts, fb)).toBe('You train 3 days a week for 12 weeks.');
  });
  it('rejects banned words and phrases, whole words only', () => {
    expect(guardExplanation('This is good for your health.', facts, fb)).toBe(fb);
    expect(guardExplanation('Time to Lose  Weight now', facts, fb)).toBe(fb);
    expect(guardExplanation('Great results ahead', facts, fb)).toBe(fb);
    expect(guardExplanation('Rest on the offbeat days.', facts, fb)).toBe('Rest on the offbeat days.');
  });
  it('rejects numbers not in facts', () => {
    expect(guardExplanation('You train 5 days.', facts, fb)).toBe(fb);
  });
  it('rejects text over 80 words', () => {
    expect(guardExplanation(Array(81).fill('go').join(' '), facts, fb)).toBe(fb);
    expect(guardExplanation(Array(80).fill('go').join(' '), facts, fb)).not.toBe(fb);
  });
  it('never throws', () => {
    expect(guardExplanation(undefined as unknown as string, undefined as unknown as { numbers: number[] }, fb)).toBe(fb);
  });
});

describe('helpers', () => {
  it('counts words and numbers', () => {
    expect(wordCount('  a b  c ')).toBe(3);
    expect(numbersIn('12-week, 2.5 and 3')).toEqual([12, 2.5, 3]);
  });
});
