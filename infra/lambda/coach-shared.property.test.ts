import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { ALLOWED, validateIntake, hasBanned, wordCount, numbersIn, guardExplanation, BANNED, hasOutcome } from './coach-shared';

const RUNS = { numRuns: 200 };

// Words with no banned terms and no digits.
const safeWord = fc.constantFrom('steady', 'strong', 'legs', 'warm', 'up', 'today', 'rest', 'jump', 'run', 'easy', 'plan', 'week', 'good', 'vibes', 'sets', 'reps');
const safeText = fc.array(safeWord, { minLength: 1, maxLength: 30 }).map((w) => w.join(' '));
const nums = fc.array(fc.integer({ min: 0, max: 500 }), { maxLength: 6 });

// Arbitrary text: random strings, lorem, banned phrases and numbers mixed in.
const mixed = fc
  .array(
    fc.oneof(
      fc.string({ maxLength: 20 }),
      fc.lorem({ maxCount: 5 }),
      fc.constantFrom(...BANNED),
      fc.constantFrom('designed to', 'you will feel', 'help you', 'build', 'stronger'),
      fc.integer({ min: 0, max: 999 }).map(String),
      fc.double({ min: 0, max: 99, noNaN: true }).map(String),
      safeWord,
    ),
    { maxLength: 120 },
  )
  .map((p) => p.join(' '));
const anyText = fc.oneof(fc.string({ maxLength: 600 }), fc.lorem({ maxCount: 150 }), mixed, safeText);

describe('Feature: ai-training-guide, Property 9: Guardrail output is always safe', () => {
  it('output is short, free of banned terms, uses only known numbers; safe text passes unchanged', () => {
    fc.assert(
      fc.property(anyText, nums, safeText, (text, numbers, fbWords) => {
        // Safe fallback: no banned terms, only numbers from facts (we append one from facts if any).
        const fallback = numbers.length ? `${fbWords} ${numbers[0]}` : fbWords;
        const facts = { numbers };
        const out = guardExplanation(text, facts, fallback);
        expect(wordCount(out)).toBeLessThanOrEqual(80);
        expect(hasBanned(out)).toBe(false);
        expect(hasOutcome(out)).toBe(false);
        expect(numbersIn(out).every((n) => numbers.includes(n))).toBe(true);
        const t = text.trim();
        const textSafe = t !== '' && wordCount(t) <= 80 && !hasBanned(t) && !hasOutcome(t) && numbersIn(t).every((n) => numbers.includes(n));
        if (textSafe) expect(out).toBe(t);
      }),
      RUNS,
    );
  });

  it('unsafe inputs (banned phrase, unknown number, too long) yield the fallback', () => {
    fc.assert(
      fc.property(safeText, fc.constantFrom(...BANNED, 'designed to', "you'll feel", 'help you', 'build', 'fitter'), fc.integer({ min: 1000, max: 5000 }), (base, banned, n) => {
        const fb = 'keep it steady';
        expect(guardExplanation(`${base} ${banned}`, { numbers: [] }, fb)).toBe(fb);
        expect(guardExplanation(`${base} ${n}`, { numbers: [1] }, fb)).toBe(fb);
        expect(guardExplanation(Array(81).fill('go').join(' '), { numbers: [] }, fb)).toBe(fb);
      }),
      RUNS,
    );
  });
});

const A = ALLOWED;
const junk = fc.anything();
const pick = <T>(vals: readonly T[]) => fc.oneof(fc.constantFrom(...vals), junk as fc.Arbitrary<unknown>);
const list = (vals: readonly unknown[]) => fc.oneof(fc.array(pick(vals), { maxLength: 12 }), junk);
const flags = (keys: readonly string[]) =>
  fc.oneof(fc.record(Object.fromEntries(keys.map((k) => [k, fc.oneof(fc.boolean(), junk)])), { requiredKeys: [] }), junk);
const structured = fc.record(
  {
    goals: list(A.goals),
    level: fc.oneof(fc.record({ lifting: pick(A.levels), running: pick(A.levels), yoga: pick(A.levels) }, { requiredKeys: [] }), junk),
    days: list(A.weekdays),
    backToBack: fc.oneof(fc.boolean(), junk),
    minutes: pick(A.minutes),
    equipment: flags(A.equipmentKeys),
    sport: flags(A.sportKeys),
    avoid: list(A.planTypes),
    skip: list(A.skip),
    canRun20: fc.oneof(fc.boolean(), junk),
    yogaDay: fc.oneof(fc.boolean(), junk),
    adjust: fc.oneof(fc.boolean(), junk),
    note: fc.oneof(fc.string({ maxLength: 1200 }), junk),
  },
  { requiredKeys: [] },
);

function checkValid(v: ReturnType<typeof validateIntake>) {
  const subset = (arr: unknown[] | undefined, allowed: readonly unknown[]) =>
    arr === undefined || arr.every((x) => allowed.includes(x));
  expect(subset(v.goals, A.goals)).toBe(true);
  if (v.goals) {
    expect(v.goals.length).toBeLessThanOrEqual(2);
    expect(new Set(v.goals).size).toBe(v.goals.length);
  }
  expect(subset(v.days, A.weekdays)).toBe(true);
  if (v.days) expect(new Set(v.days).size).toBe(v.days.length);
  if (v.minutes !== undefined) expect(A.minutes).toContain(v.minutes);
  for (const k of ['backToBack', 'canRun20', 'yogaDay', 'adjust'] as const)
    if (k in v) expect(typeof v[k]).toBe('boolean');
  expect(subset(v.avoid, A.planTypes)).toBe(true);
  expect(subset(v.skip, A.skip)).toBe(true);
  if (v.level) {
    for (const [k, val] of Object.entries(v.level)) {
      expect(A.levelKeys).toContain(k);
      expect(A.levels).toContain(val);
    }
  }
  for (const [obj, keys] of [[v.equipment, A.equipmentKeys], [v.sport, A.sportKeys]] as const) {
    if (obj) for (const [k, val] of Object.entries(obj)) {
      expect(keys as readonly string[]).toContain(k);
      expect(typeof val).toBe('boolean');
    }
  }
  if (v.note !== undefined) expect(v.note.length).toBeLessThanOrEqual(500);
  const allKeys = ['goals', 'level', 'days', 'backToBack', 'minutes', 'equipment', 'sport', 'avoid', 'skip', 'canRun20', 'yogaDay', 'adjust', 'note'];
  expect(Object.keys(v).every((k) => allKeys.includes(k))).toBe(true);
}

describe('Feature: ai-training-guide, Property 10: Parsed answers are always valid', () => {
  it.each([
    ['fc.anything()', junk],
    ['structured objects', structured],
  ])('valid and idempotent for %s', (_n, arb) => {
    fc.assert(
      fc.property(arb as fc.Arbitrary<unknown>, (x) => {
        const v = validateIntake(x);
        checkValid(v);
        expect(validateIntake(v)).toEqual(v);
      }),
      RUNS,
    );
  });
});
