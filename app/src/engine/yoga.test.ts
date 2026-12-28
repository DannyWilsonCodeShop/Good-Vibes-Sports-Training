import { describe, expect, it } from 'vitest';
import { YOGA_MOVE_SEC, YOGA_SWITCH_SEC, type YogaStep } from '../data/yoga';
import { buildYogaSession, elapsedMs, finishYogaSession, flowFor, flowSeconds, pauseYoga, resumeYoga, skipPose, stepSeconds, stepStart, timeSpentMs, yogaAt, yogaPosesDone, yogaPosesSkipped } from './yoga';

const one: YogaStep = { pose: 'yoga-plank', seconds: 10, sides: 1 };
const two: YogaStep = { pose: 'yoga-tree', seconds: 20, sides: 2 };
const flow = [one, two]; // 14 s + 48 s = 62 s

describe('stepSeconds / flowSeconds', () => {
  it('adds move, hold, and for two sides the switch and second hold', () => {
    expect(stepSeconds(one)).toBe(YOGA_MOVE_SEC + 10);
    expect(stepSeconds(two)).toBe(YOGA_MOVE_SEC + 20 + YOGA_SWITCH_SEC + 20);
    expect(flowSeconds(flow)).toBe(62);
    expect(flowSeconds([])).toBe(0);
  });
});

describe('yogaAt', () => {
  it('walks the phases of a one-sided step', () => {
    expect(yogaAt(flow, 0)).toEqual({ index: 0, phase: 'move', side: 1, left: 4, remaining: 62 });
    expect(yogaAt(flow, 3.5)).toMatchObject({ phase: 'move', left: 1 });
    expect(yogaAt(flow, 4)).toMatchObject({ index: 0, phase: 'hold1', left: 10 });
    expect(yogaAt(flow, 13.9)).toMatchObject({ index: 0, phase: 'hold1', left: 1 });
  });
  it('walks the phases of a two-sided step', () => {
    expect(yogaAt(flow, 14)).toMatchObject({ index: 1, phase: 'move', side: 1, left: 4 });
    expect(yogaAt(flow, 18)).toMatchObject({ phase: 'hold1', side: 1, left: 20 });
    expect(yogaAt(flow, 38)).toMatchObject({ phase: 'switch', side: 2, left: 4 });
    expect(yogaAt(flow, 42)).toMatchObject({ phase: 'hold2', side: 2, left: 20 });
    expect(yogaAt(flow, 61)).toMatchObject({ phase: 'hold2', left: 1, remaining: 1 });
  });
  it('is done at and after the end', () => {
    expect(yogaAt(flow, 62)).toMatchObject({ phase: 'done', remaining: 0, left: 0 });
    expect(yogaAt(flow, 999).phase).toBe('done');
  });
});

describe('yoga clock', () => {
  const y0 = { kind: 'short' as const, startedAt: 1000, pausedMs: 0, skippedMs: 0 };
  it('elapsed excludes pauses and does not move while paused', () => {
    expect(elapsedMs(y0, 6000)).toBe(5000);
    const p = pauseYoga(y0, 6000);
    expect(elapsedMs(p, 60000)).toBe(5000);
    expect(pauseYoga(p, 9000)).toBe(p);
    const r = resumeYoga(p, 16000);
    expect(r.pausedAt).toBeUndefined();
    expect(r.pausedMs).toBe(10000);
    expect(elapsedMs(r, 18000)).toBe(7000);
    expect(resumeYoga(y0, 5)).toBe(y0);
  });
  it('skip adds the rest of the current step', () => {
    const s = skipPose(y0, flow, 1000 + 5000);
    expect(elapsedMs(s, 6000)).toBe(14000);
    expect(yogaAt(flow, 14).index).toBe(1);
    const s2 = skipPose(s, flow, 6000);
    expect(elapsedMs(s2, 6000)).toBe(62000);
    expect(skipPose(s2, flow, 6000)).toBe(s2);
  });
});

describe('yoga session', () => {
  it('builds one check item per step', () => {
    const s = buildYogaSession('full', 'a', new Date(5000));
    const f = flowFor('full');
    expect(s.type).toBe('yoga');
    expect(s.mode).toBe('yoga');
    expect(s.title).toBe('Yoga · Full flow');
    expect(s.items).toHaveLength(f.length);
    expect(s.items[3].key).toBe(`yoga:3:${f[3].pose}`);
    expect(s.items.every((i) => i.tracking === 'check' && i.sets.length === 0)).toBe(true);
    expect(s.yoga).toEqual({ kind: 'full', startedAt: 5000, pausedMs: 0, skippedMs: 0 });
    expect(buildYogaSession('short', 'b', 0).title).toBe('Yoga · Short flow');
  });
  it('finish marks the poses before the current one done and records the time', () => {
    const s = buildYogaSession('short', 'a', 0);
    const f = flowFor('short');
    const t = (stepStartSec: number) => (stepStartSec + 1) * 1000;
    const startOf3 = f.slice(0, 3).reduce((a, st) => a + stepSeconds(st), 0);
    const d = finishYogaSession(s, t(startOf3));
    expect(d.items.filter((i) => i.sets.length).length).toBe(3);
    expect(d.durationSec).toBe(startOf3 + 1);
    expect(d.finishedAt).toBe(new Date(t(startOf3)).toISOString());
    const all = finishYogaSession(s, (flowSeconds(f) + 5) * 1000);
    expect(all.items.every((i) => i.sets.length === 1)).toBe(true);
  });
  it('skipping tracks the step and finish excludes skipped time and poses', () => {
    const f = flowFor('short');
    const s = buildYogaSession('short', 'a', 0);
    let y = skipPose(s.yoga!, f, 1000);
    expect(y.skipped).toEqual([0]);
    expect(y.skippedMs).toBe((stepSeconds(f[0]) - 1) * 1000);
    y = skipPose(y, f, 1000);
    expect(y.skipped).toEqual([0, 1]);
    const at = (stepStart(f, 3) + 1) * 1000 - y.skippedMs + 1000; // 1s into step 3
    const d = finishYogaSession({ ...s, yoga: y }, at + 0);
    expect(timeSpentMs(y, at)).toBe(d.durationSec! * 1000);
    expect(d.durationSec).toBe(Math.round((elapsedMs(y, at) - y.skippedMs) / 1000));
    expect(d.items.map((i) => i.sets.length > 0)).toEqual([false, false, true, ...f.slice(3).map(() => false)]);
    expect(d.items[0].skipped).toBe(true);
    expect(yogaPosesDone(d)).toBe(1);
    expect(yogaPosesSkipped(d)).toBe(2);
  });
  it('old sessions without a skipped list finish as before', () => {
    const s = buildYogaSession('short', 'a', 0);
    const d = finishYogaSession(s, (flowSeconds(flowFor('short')) + 5) * 1000);
    expect(yogaPosesSkipped(d)).toBe(0);
    expect(timeSpentMs(s.yoga!, 5000)).toBe(5000);
  });
});
