import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS } from '../data/exercises';
import { buildCalisthenicsSession } from '../engine/calisthenics';
import { buildHoops, buildJump, buildStrength } from '../engine/session';
import { finishPhrase, introPhrase, restPhrase, spokenDuration, startPhrase } from './phrases';

const now = new Date('2027-01-20T10:00:00Z');

describe('phrases', () => {
  it('speaks durations naturally', () => {
    expect(spokenDuration(45)).toBe('45 seconds');
    expect(spokenDuration(60)).toBe('1 minute');
    expect(spokenDuration(90)).toBe('1 minute 30 seconds');
    expect(spokenDuration(120)).toBe('2 minutes');
  });

  it('announces a strength set with weight and target', () => {
    const s = buildStrength({ id: 'x', plan: DEFAULT_PLANS[0], goal: 'strength', unit: 'lb', history: [], now });
    const bench = s.items.findIndex((i) => i.key === 'bench-press');
    expect(introPhrase(s, bench, 120)).toBe('Bench Press. Set 1 of 3. 120 pounds. Aim for 6 to 8 reps.');
    expect(introPhrase(s, bench, null)).toContain('Baseline set. Enter a starting weight.');
    s.items[bench].sets = [{ weight: 1, reps: 1, at: '' }, { weight: 1, reps: 1, at: '' }];
    expect(introPhrase(s, bench, 125)).toBe('Bench Press. Last set. 125 pounds. Aim for 6 to 8 reps.');
  });

  it('announces plyometric reps, each leg', () => {
    const j = buildJump({ id: 'j', history: [], run: 1, now })!;
    expect(introPhrase(j, 0, null)).toBe('Leap Ups. Set 1 of 2. 20 reps.');
    expect(introPhrase(j, 1, null)).toBe('Calf Raises. Set 1 of 2. 10 reps each leg.');
  });

  it('announces basketball sections on their first drill', () => {
    const h = buildHoops({ id: 'h', now });
    expect(introPhrase(h, 0, null)).toMatch(/^Section 1, Warmup\. Backwards walk/);
    expect(introPhrase(h, 1, null)).not.toMatch(/Section/);
  });

  it('start, rest and finish lines', () => {
    const j = buildJump({ id: 'j', history: [], run: 1, now })!;
    expect(startPhrase(j, false)).toBe('Starting Plyometrics · Week 1. 4 exercises.');
    expect(restPhrase(120, true)).toBe('Rest. Up to 2 minutes.');
    expect(restPhrase(90, false)).toBe('Rest. 1 minute 30 seconds.');
    expect(finishPhrase(5, 5)).toContain('Weekly goal met');
  });
  it('introduces a movement drill with its name and distance only', () => {
    const c = buildCalisthenicsSession(['hsd', 'mmd1', 'mmd2'], 'r', now);
    const i = c.items.findIndex((x) => x.key === 'mmd1:verticals');
    expect(introPhrase(c, i, null)).toBe('Verticals. 25 yards out and 25 yards back.');
    expect(introPhrase(c, 0, null)).toMatch(/Slow|Moderate/);
  });
});
