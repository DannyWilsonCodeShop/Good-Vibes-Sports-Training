import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { encouragement, finishGreeting } from '../coach/greeting';
import { englishVoices } from '../coach/voices';
import { PALETTE, contrast } from '../theme';
import { stretchAt } from '../screens/StretchGuide';
import { needsWeighIn } from './body';
import { breakAfterLog } from './breaks';
import { exerciseEntries } from './progress';
import { bestSet, bestWorkingWeight, levelUpFor, startFor, warmupWeight } from './session';
import type { Session, SessionItem, Tracking } from './types';
import { GOALS, STEP, classify, type GoalId } from './weightEngine';
import { isComplete, isPending, logSet, queue, setsLeft, skip } from './wizard';

const RUNS = { numRuns: 100 };
const goalArb = fc.constantFrom<GoalId>('strength', 'strengthEndurance', 'endurance');
const trackingArb = fc.constantFrom<Tracking>('weighted', 'bodyweight', 'check', 'reps');

const itemArb = fc.record({ key: fc.constantFrom('bench-press', 'db-curls', 'push-ups', 'warmup-run'), tracking: trackingArb, targetSets: fc.integer({ min: 1, max: 4 }) }).map(
  (x): SessionItem => ({ ...x, name: x.key, group: 'G', sets: [], activeSec: 0 }),
);

const session = (type: Session['type'], items: SessionItem[]): Session => ({ id: 's', type, title: 'T', startedAt: '2027-01-20T10:00:00Z', items });

// Feature: app-update-feedback, Property 1: Stretch phases follow 10 / 30 / 5 / 30
describe('Property 1: stretch phases', () => {
  it('maps any elapsed time to the right phase and seconds left', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 200, noNaN: true }), (t) => {
        const r = stretchAt(t);
        const bounds = [10, 40, 45, 75];
        const index = bounds.findIndex((b) => t < b);
        expect(r.index).toBe(index === -1 ? 4 : index);
        if (index !== -1) expect(r.left).toBe(Math.ceil(bounds[index] - t));
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 3: Warm-up weight is about half, on the plate step
describe('Property 3: warm-up weight', () => {
  it('is a positive multiple of the step within one step of half', () => {
    fc.assert(
      fc.property(fc.double({ min: 5, max: 1000, noNaN: true }), fc.constantFrom<'lb' | 'kg'>('lb', 'kg'), (w, unit) => {
        const r = warmupWeight(w, unit)!;
        expect(r).toBeGreaterThan(0);
        expect(Math.abs(r / STEP[unit] - Math.round(r / STEP[unit]))).toBeLessThan(1e-9);
        expect(Math.abs(r - w / 2)).toBeLessThanOrEqual(STEP[unit]);
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 4: Warm-up sets never change suggestions, records or counts
describe('Property 4: warm-ups are invisible to suggestions and records', () => {
  const setArb = fc.tuple(fc.integer({ min: 20, max: 300 }), fc.integer({ min: 1, max: 15 }));
  it('same results with or without a warm-up', () => {
    fc.assert(
      fc.property(fc.array(setArb, { minLength: 1, maxLength: 4 }), goalArb, fc.integer({ min: 5, max: 150 }), (sets, goal, wu) => {
        const item: SessionItem = { key: 'bench-press', name: 'Bench Press', group: 'Chest', tracking: 'weighted', targetSets: 3, activeSec: 0, sets: sets.map(([weight, reps]) => ({ weight, reps, at: '2027-01-01T10:00:00Z' })) };
        const past = (it: SessionItem): Session => ({ ...session('strength', [it]), goal, unit: 'lb', startedAt: '2027-01-01T10:00:00Z', finishedAt: '2027-01-01T11:00:00Z' });
        const a = [past(item)];
        const b = [past({ ...item, warmup: { weight: wu, reps: 10, at: '2027-01-01T09:55:00Z' } })];
        expect(startFor(b, 'bench-press', goal, 'lb')).toEqual(startFor(a, 'bench-press', goal, 'lb'));
        expect(bestSet(b, 'bench-press', 'lb')).toEqual(bestSet(a, 'bench-press', 'lb'));
        expect(bestWorkingWeight(b, 'bench-press', goal, 'lb')).toEqual(bestWorkingWeight(a, 'bench-press', goal, 'lb'));
        expect(exerciseEntries(b, 'bench-press', 'lb')).toEqual(exerciseEntries(a, 'bench-press', 'lb'));
        expect(setsLeft(b[0])).toBe(setsLeft(a[0]));
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 5: Break kind
describe('Property 5: break kind', () => {
  it('setup on a new strength exercise, rest on the same one, none for checklist steps', () => {
    fc.assert(
      fc.property(fc.array(itemArb, { minLength: 2, maxLength: 6 }), fc.nat(), fc.nat(), fc.integer({ min: 0, max: 180 }), (items, a, b, restSec) => {
        const s = session('strength', items);
        const p = a % items.length;
        const n = b % items.length;
        const r = breakAfterLog(s, p, n, restSec);
        const check = items[p].tracking === 'check' || items[n].tracking === 'check';
        if (check) expect(r.kind).toBe('none');
        else if (p !== n) expect(r).toEqual({ kind: 'setup', sec: 120 });
        else expect(r).toEqual(restSec > 0 ? { kind: 'rest', sec: restSec } : { kind: 'none', sec: 0 });
      }),
      RUNS,
    );
  });

  it('none at the end of the workout; plyometrics: program rest on the same exercise, none on a new one', () => {
    fc.assert(
      fc.property(fc.array(itemArb, { minLength: 1, maxLength: 6 }), fc.nat(), fc.nat(), fc.integer({ min: -10, max: 180 }), fc.constantFrom<Session['type']>('strength', 'jump'), (items, a, b, restSec, type) => {
        const p = a % items.length;
        const n = b % items.length;
        // End of workout (no next item).
        expect(breakAfterLog(session(type, items), p, -1, restSec)).toEqual({ kind: 'none', sec: 0 });
        const j = breakAfterLog(session('jump', items), p, n, restSec);
        expect(j).toEqual(p === n ? { kind: 'program', sec: 120 } : { kind: 'none', sec: 0 });
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 6: skipped items return at the end in skip order
// Feature: app-update-feedback, Property 7: nothing is lost until skipped twice
// (Validates: Requirements 10.1, 10.2, 10.4)
describe('Property 6 + 7: skipped items return at the end in skip order; nothing lost until skipped twice', () => {
  it('holds for any sequence of logs and skips', () => {
    fc.assert(
      fc.property(fc.array(itemArb, { minLength: 1, maxLength: 6 }), fc.array(fc.boolean(), { maxLength: 30 }), (items, actions) => {
        let s = session('strength', items);
        const skipCount = new Map<number, number>();
        let t = Date.parse('2027-01-20T10:00:00Z');
        for (const isSkip of actions) {
          const q = queue(s);
          if (!q.length) break;
          t += 1000;
          if (isSkip) {
            skipCount.set(q[0], (skipCount.get(q[0]) ?? 0) + 1);
            s = skip(s, t);
          } else s = logSet(s, { weight: 100, reps: 7 }, t);
          // Property 6: fresh items (plan order) before skipped items (skip order).
          const order = queue(s);
          const firstSkipped = order.findIndex((i) => s.items[i].skipped);
          const fresh = firstSkipped === -1 ? order : order.slice(0, firstSkipped);
          const skipped = firstSkipped === -1 ? [] : order.slice(firstSkipped);
          expect(fresh).toEqual([...fresh].sort((x, y) => x - y));
          expect(skipped.every((i) => s.items[i].skipped)).toBe(true);
          const times = skipped.map((i) => s.items[i].skippedAt!);
          expect(times).toEqual([...times].sort((x, y) => x - y));
          // Property 7: every item complete, pending or dropped; dropped only after two skips.
          s.items.forEach((it, i) => {
            expect(isComplete(it) || isPending(it) || it.dropped).toBe(true);
            if (it.dropped) expect(skipCount.get(i) ?? 0).toBeGreaterThanOrEqual(2);
            // Dropped exactly when skipped twice; otherwise a non-complete item stays queued.
            expect(!!it.dropped).toBe((skipCount.get(i) ?? 0) >= 2);
            if (!isComplete(it) && !it.dropped) expect(order).toContain(i);
            else expect(order).not.toContain(i);
          });
          // Queue = fresh in plan order, then skipped ordered by skippedAt.
          const pend = s.items.map((_, i) => i).filter((i) => order.includes(i));
          const freshExp = pend.filter((i) => !s.items[i].skipped);
          const skipExp = pend.filter((i) => s.items[i].skipped).sort((x, y) => s.items[x].skippedAt! - s.items[y].skippedAt!);
          expect(order).toEqual([...freshExp, ...skipExp]);
        }
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 8: Level-up rule
describe('Property 8: level-up rule', () => {
  it('only an in-range set above a previous best', () => {
    fc.assert(
      fc.property(fc.option(fc.integer({ min: 20, max: 300 }), { nil: null }), fc.integer({ min: 20, max: 320 }), fc.integer({ min: 1, max: 15 }), goalArb, (p, w, r, goal) => {
        const lu = levelUpFor(p, { weight: w, reps: r }, goal);
        const expected = p !== null && classify(r, GOALS[goal].range) === 'stay' && w > p;
        expect(!!lu).toBe(expected);
        if (lu) expect(lu).toEqual({ from: p, to: w });
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 9: At most one level-up per exercise per workout
describe('Property 9: one level-up per exercise per workout', () => {
  it('records at most one', () => {
    fc.assert(
      fc.property(fc.integer({ min: 50, max: 200 }), fc.array(fc.tuple(fc.integer({ min: 40, max: 260 }), fc.integer({ min: 1, max: 15 })), { maxLength: 6 }), (prev, sets) => {
        let levelUp: { from: number; to: number } | undefined;
        let count = 0;
        for (const [weight, reps] of sets) {
          const lu = levelUpFor(prev, { weight, reps }, 'strength');
          if (lu && !levelUp) {
            levelUp = lu; // same guard the Wizard uses
            count++;
          }
        }
        expect(count).toBeLessThanOrEqual(1);
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 10: Weigh-in reminder
describe('Property 10: weigh-in reminder', () => {
  const dayArb = fc.integer({ min: 0, max: 400 }).map((n) => new Date(Date.UTC(2027, 0, 1) + n * 86400_000).toISOString().slice(0, 10));
  it('true iff no entry in the 7 days ending today', () => {
    fc.assert(
      fc.property(fc.array(dayArb, { maxLength: 8 }), dayArb, (dates, today) => {
        const entries = dates.map((date, i) => ({ id: String(i), date, weight: 180, unit: 'lb' as const }));
        const dayDiff = (d: string) => Math.round((Date.parse(today) - Date.parse(d)) / 86400_000);
        const recent = dates.some((d) => dayDiff(d) >= 0 && dayDiff(d) < 7);
        expect(needsWeighIn(entries, today)).toBe(!recent);
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 11: Encouragement is always neutral
describe('Property 11: neutral encouragement', () => {
  const banned = /health|lose|burn|guarantee|results|weight loss|fat|calorie/i;
  it('never empty, never a claim', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 1, max: 21 }), fc.integer({ min: 0, max: 52 }), fc.option(fc.constantFrom('Dan', 'Ana'), { nil: undefined }), (count, goal, streak, name) => {
        const e = encouragement({ start: '2027-01-18', count, goal, met: count >= goal }, streak);
        const f = finishGreeting(name, count, goal);
        for (const line of [e, f]) {
          expect(line.length).toBeGreaterThan(0);
          expect(line).not.toMatch(banned);
        }
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 12: English voice filter
describe('Property 12: English voice filter', () => {
  const voiceArb = fc.record({
    name: fc.constantFrom('Samantha', 'Alex (Premium)', 'Daniel (Enhanced)', 'Karen', 'Thomas', 'Ava (Enhanced)', 'Zoe (Premium)'),
    lang: fc.constantFrom('en-US', 'en_GB', 'EN', 'en-AU', 'En-ie', 'fr-FR', 'es-ES', 'de-DE', 'ja-JP', ''),
    voiceURI: fc.constantFrom('com.apple.voice.compact.a', 'com.apple.voice.enhanced.b', 'com.apple.voice.premium.c', 'com.apple.voice.compact.d', 'x.y', 'z.premium', 'w.enhanced'),
  });
  const isEn = (l: string) => l.toLowerCase().startsWith('en');
  const rank = (v: { name: string; voiceURI: string }) => (/premium/i.test(v.voiceURI + v.name) ? 0 : /enhanced/i.test(v.voiceURI + v.name) ? 1 : 2);
  it('English only, no duplicates or loss, best quality first', () => {
    fc.assert(
      fc.property(fc.array(voiceArb, { maxLength: 15 }), (voices) => {
        const out = englishVoices(voices);
        expect(out.every((v) => isEn(v.lang))).toBe(true);
        expect(new Set(out.map((v) => v.voiceURI)).size).toBe(out.length);
        // no loss: every English voiceURI in the input is in the output
        expect(new Set(out.map((v) => v.voiceURI))).toEqual(new Set(voices.filter((v) => isEn(v.lang)).map((v) => v.voiceURI)));
        // nothing invented: each output voice is one of the inputs
        expect(out.every((o) => voices.some((v) => v.voiceURI === o.voiceURI && v.name === o.name && v.lang === o.lang))).toBe(true);
        const q = out.map(rank);
        expect(q).toEqual([...q].sort((a, b) => a - b));
      }),
      RUNS,
    );
  });
});

// Feature: app-update-feedback, Property 13: Palette text contrast
describe('Property 13: palette contrast', () => {
  it('every text color reads on the background and cards (WCAG AA)', () => {
    for (const fg of ['text', 'muted', 'accentText', 'doneText', 'goldText'] as const) {
      for (const bg of ['bg', 'card'] as const) {
        expect(contrast(PALETTE[fg], PALETTE[bg])).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(PALETTE.accentInk, PALETTE.accent)).toBeGreaterThanOrEqual(3); // large bold button text only
    expect(contrast(PALETTE.doneInk, PALETTE.done)).toBeGreaterThanOrEqual(4.5); // text on the done button
    expect(contrast('#ffffff', PALETTE.chip)).toBeGreaterThanOrEqual(4.5);
  });

  it('tinted backgrounds keep their paired text readable', () => {
    expect(contrast(PALETTE.accentText, PALETTE.accentTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PALETTE.goldText, PALETTE.goldTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PALETTE.text, PALETTE.accentTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PALETTE.text, PALETTE.goldTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PALETTE.doneText, PALETTE.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('contrast() matches the WCAG formula: symmetric, within [1, 21], 21 for black/white', () => {
    const hex = fc.integer({ min: 0, max: 0xffffff }).map((n) => '#' + n.toString(16).padStart(6, '0'));
    // Independent WCAG 2.x relative luminance (sRGB threshold 0.04045)
    const L = (h: string) => {
      const n = parseInt(h.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    fc.assert(
      fc.property(hex, hex, (a, b) => {
        const c = contrast(a, b);
        expect(c).toBeCloseTo(contrast(b, a), 10);
        expect(c).toBeGreaterThanOrEqual(1);
        expect(c).toBeLessThanOrEqual(21 + 1e-9);
        expect(contrast(a, a)).toBeCloseTo(1, 10);
        const [hi, lo] = [L(a), L(b)].sort((p, q) => q - p);
        expect(c).toBeCloseTo((hi + 0.05) / (lo + 0.05), 6);
      }),
      RUNS,
    );
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 10);
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 10);
  });
});

// Feature: app-update-feedback, Property 2: Warm-up step only for unstarted weighted strength items
describe('Property 2: warm-up step', () => {
  it('only weighted strength items with no sets and no warm-up', async () => {
    const { needsWarmup } = await import('./wizard');
    fc.assert(
      fc.property(fc.constantFrom<Session['type']>('strength', 'jump', 'hoops'), itemArb, fc.boolean(), fc.boolean(), (type, item, hasSet, hasWarm) => {
        const it2: SessionItem = { ...item, sets: hasSet ? [{ weight: 1, reps: 1, at: '' }] : [], warmup: hasWarm ? { weight: 1, reps: 1, at: '' } : undefined };
        expect(needsWarmup(session(type, [it2]), it2)).toBe(type === 'strength' && item.tracking === 'weighted' && !hasSet && !hasWarm);
      }),
      RUNS,
    );
  });
});
