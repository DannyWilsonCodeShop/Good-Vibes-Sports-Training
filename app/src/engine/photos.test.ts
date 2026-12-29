import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fitWithin } from './photos';

describe('fitWithin', () => {
  it('scales the long edge down to maxSide', () => {
    expect(fitWithin(4000, 3000, 1280)).toEqual({ w: 1280, h: 960 });
    expect(fitWithin(3000, 4000, 1280)).toEqual({ w: 960, h: 1280 });
  });
  it('never upscales', () => {
    expect(fitWithin(800, 600, 1280)).toEqual({ w: 800, h: 600 });
  });
  it('keeps sizes within bounds and the aspect ratio roughly', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 8000 }), fc.integer({ min: 1, max: 8000 }), (w, h) => {
        const r = fitWithin(w, h, 1280);
        expect(Math.max(r.w, r.h)).toBeLessThanOrEqual(Math.max(1280, 1));
        expect(r.w).toBeLessThanOrEqual(w);
        expect(r.h).toBeLessThanOrEqual(h);
        expect(r.w).toBeGreaterThanOrEqual(1);
        if (Math.min(w, h) * (1280 / Math.max(w, h)) > 20) expect(Math.abs(r.w / r.h - w / h) / (w / h)).toBeLessThan(0.05);
      }),
    );
  });
});
