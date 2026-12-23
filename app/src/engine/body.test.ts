import { describe, expect, it } from 'vitest';
import { bodyWeightPoints, needsWeighIn, validBodyWeight } from './body';
import { bodyWeightSk, type BodyWeight } from './types';

const e = (date: string, weight = 180, unit: 'lb' | 'kg' = 'lb'): BodyWeight => ({ id: date, date, weight, unit });

describe('needsWeighIn', () => {
  it('is true with no entries', () => expect(needsWeighIn([], '2027-01-20')).toBe(true));
  it('is false with an entry today or 6 days ago', () => {
    expect(needsWeighIn([e('2027-01-20')], '2027-01-20')).toBe(false);
    expect(needsWeighIn([e('2027-01-14')], '2027-01-20')).toBe(false);
  });
  it('is true when the latest entry is 7 or more days old', () => {
    expect(needsWeighIn([e('2027-01-13')], '2027-01-20')).toBe(true);
  });
});

describe('validBodyWeight', () => {
  it('accepts a normal weight on or before today', () => {
    expect(validBodyWeight(180, 'lb', '2027-01-20', '2027-01-20')).toBe(true);
  });
  it('rejects zero, negative, huge, future and malformed dates', () => {
    expect(validBodyWeight(0, 'lb', '2027-01-20', '2027-01-20')).toBe(false);
    expect(validBodyWeight(-5, 'kg', '2027-01-20', '2027-01-20')).toBe(false);
    expect(validBodyWeight(500, 'kg', '2027-01-20', '2027-01-20')).toBe(false);
    expect(validBodyWeight(180, 'lb', '2027-01-21', '2027-01-20')).toBe(false);
    expect(validBodyWeight(180, 'lb', '1/20/27', '2027-01-20')).toBe(false);
  });
});

describe('body weight model', () => {
  it('builds the sort key', () => expect(bodyWeightSk({ date: '2027-01-20', id: 'a1' })).toBe('BODYWT#2027-01-20#a1'));
  it('orders points oldest first in the requested unit', () => {
    const pts = bodyWeightPoints([e('2027-01-20', 100, 'kg'), e('2027-01-10', 200, 'lb')], 'lb');
    expect(pts.map((p) => p.date)).toEqual(['2027-01-10', '2027-01-20']);
    expect(pts[1].value).toBeCloseTo(220.5, 1);
  });
});
