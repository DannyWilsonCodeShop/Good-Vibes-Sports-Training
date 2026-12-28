import { describe, expect, it } from 'vitest';
import { CALI_DRILLS, caliExerciseForKey } from './calisthenics';
import { STRETCH_BY_KEY } from './exercises';

const BANNED = /\b(heal\w*|prevent\w*|injur\w*|burn\w*|fat|lose|health\w*|guarantee\w*|results?|cure\w*|medical|doctor|rehab\w*|pain\w*|therapy)\b/i;

describe('calisthenics data', () => {
  const all = CALI_DRILLS.flatMap((d) => d.exercises);

  it('has the five drills in order with 10 / 5 / 5 / 10 / 5 exercises', () => {
    expect(CALI_DRILLS.map((d) => d.id)).toEqual(['prep', 'cd1', 'cd2', 'cd3', 'recovery']);
    expect(CALI_DRILLS.map((d) => d.exercises.length)).toEqual([10, 5, 5, 10, 5]);
    expect(all).toHaveLength(35);
  });

  it('has cadences from the manual', () => {
    const prep = CALI_DRILLS[0].exercises;
    expect(prep.map((e) => e.cadence)).toEqual(['Slow', 'Slow', 'Moderate', 'Slow', 'Slow', 'Slow', 'Slow', 'Slow', 'Slow', 'Moderate']);
    expect(CALI_DRILLS[1].exercises.every((e) => e.cadence === 'Moderate')).toBe(true);
  });

  it('gives every exercise focus, why, how and tips', () => {
    for (const e of all) {
      expect(e.focus.length, e.name).toBeGreaterThanOrEqual(2);
      expect(e.focus.length, e.name).toBeLessThanOrEqual(4);
      expect(e.why.trim(), e.name).not.toBe('');
      expect(e.how.length, e.name).toBeGreaterThan(0);
      expect(e.tips.length, e.name).toBeGreaterThanOrEqual(2);
      expect(e.tips.length, e.name).toBeLessThanOrEqual(4);
    }
  });

  it('keeps keys unique and art keys unique except rear-lunge and push-ups', () => {
    expect(new Set(all.map((e) => e.key)).size).toBe(all.length);
    const counts = new Map<string, number>();
    for (const e of all) counts.set(e.art, (counts.get(e.art) ?? 0) + 1);
    const shared = [...counts].filter(([, n]) => n > 1).map(([k]) => k);
    expect(shared).toEqual(['rear-lunge']);
    expect(counts.get('push-ups')).toBe(1); // reuses the strength push-up picture
  });

  it('maps recovery items to the guided stretches', () => {
    for (const e of CALI_DRILLS[4].exercises) expect(STRETCH_BY_KEY[e.key.split('~')[0]]).toBeDefined();
    expect(caliExerciseForKey('prep:rower')?.name).toBe('Rower');
    expect(caliExerciseForKey('nope')).toBeUndefined();
  });

  it('uses no health claims, medical advice or promised results', () => {
    for (const d of CALI_DRILLS) {
      for (const t of [d.name, d.blurb, d.purpose, d.reps]) expect(t).not.toMatch(BANNED);
      for (const e of d.exercises) for (const t of [e.name, e.why, ...e.focus, ...e.how, ...e.tips]) expect(t).not.toMatch(BANNED);
    }
  });
});
