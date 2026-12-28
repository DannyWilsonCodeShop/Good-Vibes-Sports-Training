import { describe, expect, it } from 'vitest';
import { wheelOffset, wheelSlot, wheelStep } from './wheel';

describe('wheelStep', () => {
  it('wraps forward and backward', () => {
    expect(wheelStep(5, 1, 6)).toBe(0);
    expect(wheelStep(0, -1, 6)).toBe(5);
    expect(wheelStep(2, 0, 6)).toBe(2);
    expect(wheelStep(1, -13, 6)).toBe(0);
  });
});

describe('wheelOffset', () => {
  it('is 0 at the centre and spans -3..2 for six items', () => {
    const offs = [0, 1, 2, 3, 4, 5].map((i) => wheelOffset(i, 0, 6));
    expect(offs).toEqual([0, 1, 2, -3, -2, -1]);
    expect(Math.min(...offs)).toBe(-3);
    expect(Math.max(...offs)).toBe(2);
  });
  it('loops past the end', () => {
    expect(wheelOffset(0, 5, 6)).toBe(1);
    expect(wheelOffset(4, 5, 6)).toBe(-1);
    expect(wheelOffset(2, 5, 6)).toBe(-3);
  });
});

describe('wheelSlot', () => {
  it('centre is full size and visible', () => {
    expect(wheelSlot(0)).toMatchObject({ x: 0, y: 0, scale: 1, opacity: 1, hidden: false });
  });
  it('is symmetric and shrinks with distance', () => {
    expect(wheelSlot(-1).x).toBe(-wheelSlot(1).x);
    expect(wheelSlot(1).scale).toBeGreaterThan(wheelSlot(2).scale);
    expect(wheelSlot(1).opacity).toBeGreaterThan(wheelSlot(2).opacity);
    expect(wheelSlot(2).y).toBeGreaterThan(wheelSlot(1).y);
  });
  it('hides offset -3', () => {
    expect(wheelSlot(-3)).toMatchObject({ hidden: true, opacity: 0 });
    expect(wheelSlot(-2).hidden).toBe(false);
  });
});
