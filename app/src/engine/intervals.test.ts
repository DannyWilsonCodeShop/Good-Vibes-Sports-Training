import { describe, expect, it } from 'vitest';
import { completedSprints, cuesBetween, cuesFor, defaultIntervalPlan, intervalPlanFor, planSec, positionAt, segments } from './intervals';

describe('intervalPlanFor', () => {
  it('adds a sprint every two Build weeks up to 8', () => {
    const n = (w: number) => intervalPlanFor('build', w, 8, 60).sprints;
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(n)).toEqual([6, 6, 7, 7, 8, 8, 8, 8]);
    expect(intervalPlanFor('build', 1, 8, 60)).toMatchObject({ sprintSec: 30, restSec: 90, warmupSec: 300, cooldownSec: 300 });
  });
  it('uses 6 x 45/90 in the first half of Peak and 8 x 45/75 later', () => {
    expect(intervalPlanFor('peak', 1, 4, 60)).toMatchObject({ sprints: 6, sprintSec: 45, restSec: 90 });
    expect(intervalPlanFor('peak', 2, 4, 60)).toMatchObject({ sprints: 6, sprintSec: 45, restSec: 90 });
    expect(intervalPlanFor('peak', 3, 4, 60)).toMatchObject({ sprints: 8, sprintSec: 45, restSec: 75 });
    expect(intervalPlanFor('peak', 1, 1, 60).sprints).toBe(6);
  });
  it('reduces sprints to fit the minutes but never below 4', () => {
    const p = intervalPlanFor('peak', 4, 4, 22);
    expect(planSec(p)).toBeLessThanOrEqual(22 * 60);
    expect(p.sprints).toBe(6);
    expect(intervalPlanFor('build', 1, 4, 5).sprints).toBe(4);
  });
  it('defaults to 6 x 30/90', () => {
    expect(defaultIntervalPlan()).toEqual({ warmupSec: 300, sprints: 6, sprintSec: 30, restSec: 90, cooldownSec: 300 });
  });
});

describe('segments and positionAt', () => {
  const plan = defaultIntervalPlan();
  const segs = segments(plan);
  it('runs warm-up, alternating sprint and rest with no last rest, cool-down', () => {
    expect(segs.map((s) => s.kind).join(',')).toBe('warmup,sprint,rest,sprint,rest,sprint,rest,sprint,rest,sprint,rest,sprint,cooldown');
    expect(segs.reduce((n, s) => n + s.sec, 0)).toBe(planSec(plan));
  });
  it('finds the part containing a time and never goes negative', () => {
    expect(positionAt(segs, 0)).toMatchObject({ index: 0, leftMs: 300_000, done: false });
    expect(positionAt(segs, 300_000)).toMatchObject({ index: 1, leftMs: 30_000 });
    expect(positionAt(segs, 329_999)).toMatchObject({ index: 1, leftMs: 1 });
    expect(positionAt(segs, 330_000).segment.kind).toBe('rest');
    const end = planSec(plan) * 1000;
    expect(positionAt(segs, end)).toMatchObject({ done: true, leftMs: 0, totalLeftMs: 0 });
    expect(positionAt(segs, end * 3).totalLeftMs).toBe(0);
    expect(positionAt(segs, -50).leftMs).toBe(300_000);
  });
  it('counts completed sprints', () => {
    expect(completedSprints(segs, 329_999)).toBe(0);
    expect(completedSprints(segs, 330_000)).toBe(1);
    expect(completedSprints(segs, planSec(plan) * 1000)).toBe(6);
  });
});

describe('cuesFor', () => {
  const segs = segments(defaultIntervalPlan());
  const cues = cuesFor(segs);
  it('speaks each part at its start with a beep', () => {
    const starts = cues.filter((c) => c.type === 'start');
    expect(starts).toHaveLength(segs.length);
    expect(starts[0]).toMatchObject({ atMs: 0, say: 'Warm up, easy pace' });
    expect(starts[1]).toMatchObject({ atMs: 300_000, say: 'Sprint', beep: 'go' });
    expect(starts[2].say).toBe('Rest, walk or jog easy');
    expect(starts[starts.length - 1].say).toBe('Cool down, easy pace');
    expect(starts[1].beep).not.toBe(starts[2].beep);
  });
  it('counts 3-2-1 before the end of each sprint and rest only', () => {
    const counts = cues.filter((c) => c.type === 'count');
    expect(counts).toHaveLength(11 * 3);
    expect(cuesBetween(cues, 326_000, 330_000).map((c) => c.say)).toEqual(['3', '2', '1', 'Rest, walk or jog easy']);
  });
  it('is in time order', () => {
    expect(cues.map((c) => c.atMs)).toEqual([...cues.map((c) => c.atMs)].sort((a, b) => a - b));
  });
});
