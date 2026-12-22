import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS } from '../data/exercises';
import { bestSet, buildHoops, buildJump, buildStrength, jumpProgress, recommendAfter, startFor } from './session';
import type { Session, SessionItem } from './types';

const bench = (sets: [number, number][], baseline = false): SessionItem => ({
  key: 'bench-press',
  name: 'Bench Press',
  group: 'Chest',
  tracking: 'weighted',
  targetSets: 3,
  baseline,
  activeSec: 0,
  sets: sets.map(([weight, reps]) => ({ weight, reps, at: '2027-01-01T10:00:00Z' })),
});

const strength = (over: Partial<Session> & Pick<Session, 'items'>): Session => ({
  id: Math.random().toString(),
  type: 'strength',
  title: 'Push Day',
  goal: 'strength',
  unit: 'lb',
  startedAt: '2027-01-01T10:00:00Z',
  finishedAt: '2027-01-01T11:00:00Z',
  ...over,
});

describe('startFor', () => {
  it('needs a baseline with no history', () => {
    expect(startFor([], 'bench-press', 'strength', 'lb')).toMatchObject({ weight: null, baseline: true });
  });
  it('starts at the last working weight for the same goal', () => {
    const h = [strength({ items: [bench([[135, 9], [140, 7], [140, 6]], true)] })];
    expect(startFor(h, 'bench-press', 'strength', 'lb')).toMatchObject({ weight: 140, baseline: false });
  });
  it('uses the most recent session', () => {
    const h = [
      strength({ startedAt: '2027-01-01T10:00:00Z', items: [bench([[140, 7]])] }),
      strength({ startedAt: '2027-01-08T10:00:00Z', items: [bench([[150, 6]])] }),
    ];
    expect(startFor(h, 'bench-press', 'strength', 'lb').weight).toBe(150);
  });
  it('stays in baseline if the baseline never reached the range', () => {
    const h = [strength({ items: [bench([[95, 15], [125, 11]], true)] })];
    expect(startFor(h, 'bench-press', 'strength', 'lb')).toMatchObject({ weight: 130, baseline: true });
  });
  it('estimates from another goal as a baseline', () => {
    const h = [strength({ items: [bench([[140, 7]])] })];
    const plan = startFor(h, 'bench-press', 'endurance', 'lb');
    expect(plan.baseline).toBe(true);
    expect(plan.weight).toBeLessThan(140);
  });
  it('ignores unfinished and non-strength sessions', () => {
    const h = [
      strength({ finishedAt: undefined, items: [bench([[140, 7]])] }),
      strength({ type: 'jump', items: [bench([[140, 7]])] }),
    ];
    expect(startFor(h, 'bench-press', 'strength', 'lb').weight).toBeNull();
  });
  it('converts kg history to lb', () => {
    const h = [strength({ unit: 'kg', items: [bench([[60, 7]])] })];
    expect(startFor(h, 'bench-press', 'strength', 'lb').weight).toBe(130);
  });
});

describe('recommendAfter', () => {
  it('uses big jumps only in baseline', () => {
    expect(recommendAfter({ weight: 95, reps: 15 }, 'strength', 'lb', true).weight).toBeGreaterThan(100);
    expect(recommendAfter({ weight: 95, reps: 15 }, 'strength', 'lb', false).weight).toBe(100);
  });
});

describe('bestSet', () => {
  it('finds the heaviest set', () => {
    const h = [strength({ items: [bench([[135, 8], [140, 7], [140, 6]])] })];
    expect(bestSet(h, 'bench-press', 'lb')).toEqual({ weight: 140, reps: 7 });
  });
});

describe('builders', () => {
  const now = new Date('2027-01-20T10:00:00Z');
  it('strength: warm-up run + guided stretch, 12 exercises, guided stretch cool-down', () => {
    const s = buildStrength({ id: 'x', plan: DEFAULT_PLANS[0], goal: 'strength', unit: 'lb', history: [], now });
    expect(s.items[0]).toMatchObject({ group: 'Warm up', key: 'warmup-run', name: 'Warm up run' });
    expect(s.items.slice(1, 6).map((i) => i.key)).toEqual(['overhead-arm-pull', 'rear-lunge', 'extend-and-flex', 'thigh-stretch', 'single-leg-over']);
    expect(s.items.slice(-5).map((i) => i.key)).toEqual(['overhead-arm-pull~cool', 'rear-lunge~cool', 'extend-and-flex~cool', 'thigh-stretch~cool', 'single-leg-over~cool']);
    expect(s.items[s.items.length - 1].group).toBe('Cool down');
    expect(s.items.filter((i) => i.tracking !== 'check')).toHaveLength(12);
    expect(s.items.find((i) => i.key === 'bench-press')?.baseline).toBe(true);
  });

  it('jump: week 1 Monday has no Wednesday-only exercises', () => {
    const s = buildJump({ id: 'j', history: [], run: 1, now })!;
    expect(s).toMatchObject({ week: 1, dayIndex: 0, dayName: 'Mon' });
    expect(s.items.map((i) => i.key)).toEqual(['leap-ups', 'plyo-calf-raises', 'step-ups', 'thrust-ups']);
    expect(s.items[0]).toMatchObject({ targetSets: 2, targetReps: 20 });
  });

  it('jump: Wednesday adds burnouts and squat hops; week 13 is skipped', () => {
    const done = (week: number, dayIndex: number): Session => ({
      id: `${week}-${dayIndex}`,
      type: 'jump',
      title: '',
      run: 1,
      week,
      dayIndex,
      startedAt: '2027-01-01T10:00:00Z',
      finishedAt: '2027-01-01T11:00:00Z',
      items: [],
    });
    const wed = buildJump({ id: 'j', history: [done(1, 0)], run: 1, now })!;
    expect(wed.dayName).toBe('Wed');
    expect(wed.items.map((i) => i.key)).toContain('squat-hops');

    const through12: Session[] = [];
    for (let w = 1; w <= 12; w++) for (let d = 0; d < 3; d++) through12.push(done(w, d));
    expect(jumpProgress(through12, 1)[12]).toBe(3);
    const next = buildJump({ id: 'j', history: through12, run: 1, now })!;
    expect(next.week).toBe(14);
  });

  it('hoops: every drill from the routine, sprints log seconds', () => {
    const s = buildHoops({ id: 'h', now });
    expect(s.items[0].group).toBe('Warmup');
    const sprints = s.items.find((i) => i.key === 'sprints/seventeens')!;
    expect(sprints).toMatchObject({ tracking: 'seconds', targetSets: 3 });
  });
});
