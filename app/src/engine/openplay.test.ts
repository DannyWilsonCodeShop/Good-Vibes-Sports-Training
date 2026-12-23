import { describe, expect, it } from 'vitest';
import {
  breakMs,
  endBreak,
  finish,
  finishOpenPlaySession,
  newOpenPlaySession,
  onBreak,
  playMs,
  startBreak,
  startOpenPlay,
} from './openplay';

describe('open play timer', () => {
  it('no breaks: play time is elapsed time', () => {
    const op = startOpenPlay(1000);
    expect(playMs(op, 61000)).toBe(60000);
    expect(breakMs(op, 61000)).toBe(0);
    expect(onBreak(op)).toBe(false);
  });

  it('one break is excluded from play time', () => {
    let op = startOpenPlay(0);
    op = startBreak(op, 10000);
    expect(onBreak(op)).toBe(true);
    op = endBreak(op, 15000);
    expect(onBreak(op)).toBe(false);
    expect(breakMs(op, 30000)).toBe(5000);
    expect(playMs(op, 30000)).toBe(25000);
  });

  it('an open break counts up to now', () => {
    const op = startBreak(startOpenPlay(0), 10000);
    expect(breakMs(op, 25000)).toBe(15000);
    expect(playMs(op, 25000)).toBe(10000);
  });

  it('finish during a break closes it at now and freezes the totals', () => {
    const op = finish(startBreak(startOpenPlay(0), 10000), 20000, 'good run');
    expect(onBreak(op)).toBe(false);
    expect(op.breaks[0].end).toBe(20000);
    expect(op.notes).toBe('good run');
    expect(playMs(op, 99999)).toBe(10000);
    expect(breakMs(op, 99999)).toBe(10000);
  });

  it('no-ops return the same object', () => {
    const op = startOpenPlay(0);
    expect(endBreak(op, 5)).toBe(op);
    const b = startBreak(op, 5);
    expect(startBreak(b, 6)).toBe(b);
    expect(startBreak(finish(op, 9), 10)).toEqual(finish(op, 9));
  });

  it('never goes negative when the clock is behind', () => {
    const op = startOpenPlay(1000);
    expect(playMs(op, 0)).toBe(0);
  });

  it('builds and finishes an open-play session', () => {
    const now = new Date('2025-01-01T10:00:00Z');
    const s = newOpenPlaySession({ id: 'x', now, focus: 'shooting' });
    expect(s.type).toBe('hoops');
    expect(s.mode).toBe('openplay');
    expect(s.items).toEqual([]);
    const end = new Date(now.getTime() + 600000);
    const f = finishOpenPlaySession(s, end);
    expect(f.finishedAt).toBe(end.toISOString());
    expect(f.durationSec).toBe(600);
  });
});
