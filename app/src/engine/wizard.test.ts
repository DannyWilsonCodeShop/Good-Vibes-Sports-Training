import { describe, expect, it } from 'vitest';
import type { Session, SessionItem } from './types';
import {
  STINT_CAP_SEC,
  begin,
  currentIndex,
  doNow,
  finish,
  liveActiveSec,
  logSet,
  setsLeft,
  skip,
  undoLastSet,
  upcoming,
} from './wizard';

const item = (key: string, targetSets = 2): SessionItem => ({
  key,
  name: key,
  group: 'G',
  tracking: 'weighted',
  targetSets,
  sets: [],
  activeSec: 0,
});

const T0 = Date.parse('2027-01-20T10:00:00Z');
const sec = (n: number) => T0 + n * 1000;

const fresh = (): Session =>
  begin(
    { id: 's1', type: 'strength', title: 'Push', startedAt: new Date(T0).toISOString(), items: [item('a'), item('b'), item('c')] },
    T0,
  );

describe('queue', () => {
  it('goes item by item, set by set', () => {
    let s = fresh();
    expect(currentIndex(s)).toBe(0);
    s = logSet(s, { weight: 100, reps: 7 }, sec(60));
    expect(currentIndex(s)).toBe(0);
    s = logSet(s, { weight: 100, reps: 7 }, sec(120));
    expect(currentIndex(s)).toBe(1);
    expect(setsLeft(s)).toBe(4);
  });

  it('skip for now moves to the end, skipping again drops it', () => {
    let s = skip(fresh(), sec(5));
    expect(currentIndex(s)).toBe(1);
    expect(upcoming(s)).toEqual([2, 0]);
    s = logSet(logSet(s, { weight: 1, reps: 1 }, sec(10)), { weight: 1, reps: 1 }, sec(20));
    s = logSet(logSet(s, { weight: 1, reps: 1 }, sec(30)), { weight: 1, reps: 1 }, sec(40));
    expect(currentIndex(s)).toBe(0);
    s = skip(s, sec(50));
    expect(s.items[0].dropped).toBe(true);
    expect(currentIndex(s)).toBe(-1);
  });

  it('skipped items return in the order they were skipped, with skippedAt set once', () => {
    let s = skip(fresh(), sec(5)); // skips a
    s = skip(s, sec(10)); // skips b
    expect(s.items[0].skippedAt).toBe(sec(5));
    expect(s.items[1].skippedAt).toBe(sec(10));
    expect(currentIndex(s)).toBe(2);
    s = doNow(s, 1, sec(11));
    s = skip(s, sec(12)); // b again: dropped, skippedAt unchanged
    expect(s.items[1].dropped).toBe(true);
    expect(s.items[1].skippedAt).toBe(sec(10));
    expect(upcoming(s)).toEqual([0]);
  });

  it('do now jumps to any item, and back to order after', () => {
    let s = doNow(fresh(), 2, sec(5));
    expect(currentIndex(s)).toBe(2);
    s = logSet(logSet(s, { weight: 1, reps: 1 }, sec(10)), { weight: 1, reps: 1 }, sec(20));
    expect(currentIndex(s)).toBe(0);
  });

  it('undo removes the latest set and returns to it', () => {
    let s = fresh();
    s = logSet(logSet(s, { weight: 1, reps: 1 }, sec(10)), { weight: 1, reps: 2 }, sec(20));
    expect(currentIndex(s)).toBe(1);
    s = undoLastSet(s, sec(25));
    expect(currentIndex(s)).toBe(0);
    expect(s.items[0].sets).toHaveLength(1);
  });
});

describe('time per item', () => {
  it('counts time while the item is on screen', () => {
    let s = fresh();
    s = logSet(s, { weight: 1, reps: 1 }, sec(90));
    s = logSet(s, { weight: 1, reps: 1 }, sec(200));
    expect(s.items[0].activeSec).toBe(200);
    expect(s.items[0].startedAt).toBe(new Date(T0).toISOString());
    expect(s.items[0].endedAt).toBe(new Date(sec(200)).toISOString());
    expect(liveActiveSec(s, 1, sec(260))).toBe(60);
  });

  it('pauses while skipped and resumes later', () => {
    let s = skip(fresh(), sec(30)); // a: 30s
    s = doNow(s, 0, sec(100)); // b: 70s
    s = logSet(s, { weight: 1, reps: 1 }, sec(130)); // a: +30s
    expect(s.items[0].activeSec).toBe(60);
    expect(s.items[1].activeSec).toBe(70);
  });

  it('caps one long stretch', () => {
    const s = logSet(fresh(), { weight: 1, reps: 1 }, sec(5 * 3600));
    expect(s.items[0].activeSec).toBe(STINT_CAP_SEC);
  });

  it('finish closes the clock and records duration', () => {
    const s = finish(logSet(fresh(), { weight: 1, reps: 1 }, sec(30)), sec(45));
    expect(s.timer).toBeUndefined();
    expect(s.items[0].activeSec).toBe(45);
    expect(s.durationSec).toBe(45);
    expect(s.finishedAt).toBe(new Date(sec(45)).toISOString());
  });
});
