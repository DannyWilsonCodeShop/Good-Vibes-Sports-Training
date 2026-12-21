import { describe, expect, it } from 'vitest';
import {
  GOALS,
  classify,
  isPersonalRecord,
  nextBaselineSet,
  nextSessionStart,
  nextSet,
  perSide,
} from './weightEngine';

const strength = GOALS.strength.range; // 6-8
const fourToSix = { min: 4, max: 6 };

describe('nextSet (video rules)', () => {
  it('adds 5 lb when the top of the range is hit (video: 135x6 -> 140)', () => {
    expect(nextSet({ weight: 135, reps: 6 }, fourToSix, 'lb')).toMatchObject({ action: 'increase', weight: 140 });
  });
  it('adds 5 lb when reps exceed the range (video: 135x8 -> 140)', () => {
    expect(nextSet({ weight: 135, reps: 8 }, fourToSix, 'lb').weight).toBe(140);
  });
  it('stays and marks working weight inside the range (video: 140x5 stays)', () => {
    expect(nextSet({ weight: 140, reps: 5 }, fourToSix, 'lb')).toMatchObject({
      action: 'stay',
      weight: 140,
      isWorkingWeight: true,
    });
  });
  it('drops one step below the range', () => {
    expect(nextSet({ weight: 140, reps: 3 }, fourToSix, 'lb').weight).toBe(135);
    expect(nextSet({ weight: 60, reps: 5 }, strength, 'kg').weight).toBe(58);
  });
  it('never recommends below one step', () => {
    expect(nextSet({ weight: 5, reps: 1 }, strength, 'lb').weight).toBe(5);
  });
});

describe('goal ranges', () => {
  it('match the user-chosen goals', () => {
    expect(GOALS.strength.range).toEqual({ min: 6, max: 8 });
    expect(GOALS.strengthEndurance.range).toEqual({ min: 8, max: 10 });
    expect(GOALS.endurance.range).toEqual({ min: 10, max: 12 });
  });
  it('classifies 7 as in range for strength', () => {
    expect(classify(7, strength)).toBe('stay');
  });
});

describe('nextSessionStart', () => {
  it('starts next week at the in-range working weight (video week 1 -> week 2 = 140)', () => {
    const week1 = [
      { weight: 135, reps: 8 },
      { weight: 140, reps: 5 },
      { weight: 140, reps: 4 },
    ];
    expect(nextSessionStart(week1, fourToSix, 'lb')).toBe(140);
  });
  it('never starts at a weight that hit the top of the range', () => {
    expect(nextSessionStart([{ weight: 135, reps: 6 }], fourToSix, 'lb')).toBe(140);
  });
  it('returns null without history so a baseline is needed', () => {
    expect(nextSessionStart([], strength, 'lb')).toBeNull();
  });
});

describe('nextBaselineSet', () => {
  it('jumps more than one step when far above the range', () => {
    // 135 x 15 on a 6-8 range -> e1RM 202.5 -> weight for 7 reps ~164 -> 165
    expect(nextBaselineSet({ weight: 135, reps: 15 }, strength, 'lb')).toMatchObject({ action: 'increase', weight: 165 });
  });
  it('drops more than one step when far below the range', () => {
    const r = nextBaselineSet({ weight: 135, reps: 2 }, strength, 'lb');
    expect(r.action).toBe('decrease');
    expect(r.weight).toBeLessThan(130);
  });
  it('uses the normal step when close to the range', () => {
    expect(nextBaselineSet({ weight: 135, reps: 9 }, strength, 'lb').weight).toBe(140);
    expect(nextBaselineSet({ weight: 135, reps: 7 }, strength, 'lb').isWorkingWeight).toBe(true);
  });
});

describe('helpers', () => {
  it('detects personal records', () => {
    expect(isPersonalRecord({ weight: 140, reps: 5 }, { weight: 145, reps: 4 })).toBe(true);
    expect(isPersonalRecord({ weight: 140, reps: 5 }, { weight: 140, reps: 6 })).toBe(true);
    expect(isPersonalRecord({ weight: 140, reps: 5 }, { weight: 140, reps: 5 })).toBe(false);
  });
  it('computes weight per side', () => {
    expect(perSide(140, 45)).toBe(47.5);
  });
});
