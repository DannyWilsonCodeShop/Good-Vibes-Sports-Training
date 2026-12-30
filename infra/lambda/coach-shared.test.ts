import { describe, expect, it } from 'vitest';
import { guardExplanation, hasOutcome, numbersIn, validateIntake, wordCount } from './coach-shared';

describe('hasOutcome (Req 10.4a)', () => {
  const bad = [
    'This routine is designed to help you build a solid training base across different movement types over the coming weeks.',
    "You'll feel stronger", 'You’ll feel great', 'This will help', 'It is designed to fit your week', 'build a solid base',
    'Meant to keep you moving', 'It aims to cover legs', 'so you can run', 'so that you rest', 'in order to rest',
    'to improve your run', 'Boost your week', 'develop skills', 'strengthen your legs', 'it will get you moving',
    'you will see a run on Monday', "you'll see", 'you will notice', 'good gains', 'transform your week', 'achieve more',
    'reach your goal', 'ensure rest', 'fitter', 'set you up', 'prepare you', 'on track to run', 'a foundation for running',
    'You will  soon   become   a runner', 'HELPING you',
  ];
  for (const s of bad) it(`rejects: ${s}`, () => expect(hasOutcome(s)).toBe(true));
  const good = [
    'This week has 4 workouts: Strength on Monday and Thursday, a run on Tuesday and yoga on Saturday. Your goal is strength.',
    "You'll do strength training on Monday", 'Week 1 is the Foundation phase', 'Your goal is strength',
    'Goals: running and mobility', 'You will run on Tuesday', 'Sessions run about 45 minutes.',
  ];
  for (const s of good) it(`allows: ${s}`, () => expect(hasOutcome(s)).toBe(false));
  it('guardExplanation falls back on outcome wording', () => {
    expect(guardExplanation("You'll feel stronger", { numbers: [] }, 'FB')).toBe('FB');
    expect(guardExplanation('Your goal is strength', { numbers: [] }, 'FB')).toBe('Your goal is strength');
  });
});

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
