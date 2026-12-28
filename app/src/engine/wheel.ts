/** Pure math for the Home type wheel. */

/** Move `index` by `delta` positions around a loop of `n` items. */
export function wheelStep(index: number, delta: number, n: number): number {
  return (((index + delta) % n) + n) % n;
}

/** Signed distance of item `i` from the centre item, in -floor(n/2)..ceil(n/2)-1 (n=6: -3..2). */
export function wheelOffset(i: number, center: number, n: number): number {
  const lo = -Math.floor(n / 2);
  return wheelStep(i - center - lo, 0, n) + lo;
}

export interface WheelSlot {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  hidden: boolean;
}

// Position on the arc for offsets -2..2 for a centre card 270 px wide. x in px from the wheel centre, y in px below the centre card.
const SLOTS: Record<number, WheelSlot> = {
  0: { x: 0, y: 0, scale: 1, opacity: 1, hidden: false },
  1: { x: 165, y: 16, scale: 0.6, opacity: 0.8, hidden: false },
  2: { x: 232, y: 34, scale: 0.46, opacity: 0.5, hidden: false },
};

/** Arc slot for an offset. Offsets beyond ±2 are hidden (zero opacity) at the nearest edge. */
export function wheelSlot(offset: number): WheelSlot {
  const a = Math.abs(offset);
  const sign = offset < 0 ? -1 : 1;
  if (a > 2) {
    const s = SLOTS[2];
    return { x: sign * (s.x + 40), y: s.y + 10, scale: s.scale * 0.8, opacity: 0, hidden: true };
  }
  const s = SLOTS[a];
  return { ...s, x: sign * s.x };
}
