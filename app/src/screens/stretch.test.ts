import { describe, expect, it } from 'vitest';
import { stretchAt } from './StretchGuide';

describe('stretch timing', () => {
  it('10 s ready, 30 s side 1, 5 s switch, 30 s side 2', () => {
    expect(stretchAt(0)).toMatchObject({ index: 0, left: 10 });
    expect(stretchAt(9.5)).toMatchObject({ index: 0, left: 1 });
    expect(stretchAt(10)).toMatchObject({ index: 1, left: 30 });
    expect(stretchAt(39.9)).toMatchObject({ index: 1, left: 1 });
    expect(stretchAt(40)).toMatchObject({ index: 2, left: 5 });
    expect(stretchAt(45)).toMatchObject({ index: 3, left: 30 });
    expect(stretchAt(75)).toMatchObject({ index: 4 });
  });
});
