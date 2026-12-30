import { describe, expect, it } from 'vitest';
import { effectiveNow, needsStretchGate, pauseSession, resumeSession, restLeftSec, pausedTotalMs } from './pause';
import type { Session, SessionItem } from './types';
import { begin, finish, liveActiveSec, logSet } from './wizard';

const item = (key: string, tracking: SessionItem['tracking'] = 'check'): SessionItem => ({ key, name: key, group: 'Warm up', tracking, targetSets: 1, sets: [], activeSec: 0 });
const base = (items: SessionItem[], startedAt = 0): Session => ({ id: 's', type: 'strength', title: 'T', startedAt: new Date(startedAt).toISOString(), items });
const S = 1000;

describe('pause and resume', () => {
  it('excludes paused time from the item clock, over several pauses', () => {
    let s = begin(base([item('a', 'bodyweight')]), 0);
    expect(liveActiveSec(s, 0, 10 * S)).toBe(10);
    s = pauseSession(s, 10 * S);
    expect(liveActiveSec(s, 0, 50 * S)).toBe(10); // frozen
    s = resumeSession(s, 70 * S); // 60 s paused
    expect(liveActiveSec(s, 0, 75 * S)).toBe(15);
    s = pauseSession(s, 75 * S);
    s = resumeSession(s, 95 * S); // 20 s paused
    expect(liveActiveSec(s, 0, 100 * S)).toBe(20);
    expect(s.pausedMs).toBe(80 * S);
    expect(s.paused).toBeUndefined();
  });

  it('keeps the time left in a break and moves its end on resume', () => {
    let s: Session = { ...begin(base([item('a', 'bodyweight')]), 0), rest: { until: 90 * S, total: 90 } };
    s = pauseSession(s, 30 * S); // 60 s left
    expect(restLeftSec(s, 500 * S)).toBe(60);
    s = resumeSession(s, 200 * S);
    expect(s.rest?.until).toBe(260 * S);
    expect(restLeftSec(s, 200 * S)).toBe(60);
  });

  it('pausing twice or resuming when not paused changes nothing', () => {
    const s = begin(base([item('a')]), 0);
    const p = pauseSession(s, 5 * S);
    expect(pauseSession(p, 9 * S).paused?.at).toBe(5 * S);
    expect(resumeSession(s, 9 * S)).toBe(s);
    expect(effectiveNow(p, 99 * S)).toBe(5 * S);
    expect(pausedTotalMs(p, 25 * S)).toBe(20 * S);
  });

  it('saved workout time and item time do not count the pause', () => {
    let s = begin(base([item('a', 'bodyweight')], 0), 0);
    s = pauseSession(s, 20 * S);
    s = resumeSession(s, 120 * S); // 100 s paused
    s = logSet(s, { weight: 0, reps: 5 }, 150 * S);
    expect(s.items[0].activeSec).toBe(50);
    const done = finish(s, 150 * S);
    expect(done.durationSec).toBe(50);
  });

  it('finishing while paused counts the pause that is still running', () => {
    let s = begin(base([item('a', 'bodyweight')], 0), 0);
    s = pauseSession(s, 20 * S);
    const done = finish(s, 200 * S);
    expect(done.durationSec).toBe(20);
    expect(done.items[0].activeSec).toBe(20);
    expect(done.paused).toBeUndefined();
  });
});

describe('Ready for the stretches gate', () => {
  const warm = () => base([item('warmup-run'), item('overhead-arm-pull'), item('rear-lunge')]);
  const withRunDone = (s: Session): Session => ({ ...s, items: s.items.map((it, i) => (i === 0 ? { ...it, sets: [{ weight: 0, reps: 1, at: 'x' }] } : it)) });

  it('shows once the warm-up run is done and the first stretch is next', () => {
    expect(needsStretchGate(warm())).toBe(false);
    expect(needsStretchGate(withRunDone(warm()))).toBe(true);
  });
  it('is gone after Start stretches', () => {
    expect(needsStretchGate({ ...withRunDone(warm()), stretchStarted: true })).toBe(false);
  });
  it('is not shown for later stretches or the cool-down', () => {
    const s = withRunDone(warm());
    const later = { ...s, items: s.items.map((it, i) => (i === 1 ? { ...it, sets: [{ weight: 0, reps: 1, at: 'x' }] } : it)) };
    expect(needsStretchGate(later)).toBe(false);
    const cool = withRunDone(base([item('warmup-run'), item('overhead-arm-pull~cool')]));
    expect(needsStretchGate(cool)).toBe(false);
  });
  it('is not shown when the run was skipped', () => {
    const s = warm();
    expect(needsStretchGate({ ...s, items: s.items.map((it, i) => (i === 0 ? { ...it, skipped: true } : it)) })).toBe(false);
  });
});
