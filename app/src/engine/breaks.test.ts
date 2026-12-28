import { describe, expect, it } from 'vitest';
import { breakAfterLog } from './breaks';
import type { Session, SessionItem } from './types';

const item = (key: string, tracking: SessionItem['tracking'] = 'weighted'): SessionItem => ({
  key, name: key, group: 'g', tracking, targetSets: 3, sets: [], activeSec: 0,
});
const sess = (type: Session['type'], items: SessionItem[]): Session =>
  ({ id: 's', type, title: 't', startedAt: '2027-01-01T00:00:00Z', items });

describe('breakAfterLog', () => {
  const strength = sess('strength', [item('a'), item('b'), item('c', 'check')]);
  it('strength: same exercise -> rest with restSec', () => {
    expect(breakAfterLog(strength, 0, 0, 90)).toEqual({ kind: 'rest', sec: 90 });
  });
  it('strength: new exercise -> 120 s setup', () => {
    expect(breakAfterLog(strength, 0, 1, 90)).toEqual({ kind: 'setup', sec: 120 });
  });
  it('check items and end of workout -> none', () => {
    expect(breakAfterLog(strength, 1, 2, 90).kind).toBe('none');
    expect(breakAfterLog(strength, 1, -1, 90).kind).toBe('none');
  });
  it('calisthenics: no rest or setup pause between exercises', () => {
    const cali = sess('calisthenics', [item('a', 'bodyweight'), item('b', 'bodyweight'), item('c', 'check')]);
    expect(breakAfterLog(cali, 0, 1, 90).kind).toBe('none');
    expect(breakAfterLog(cali, 0, 0, 90).kind).toBe('none');
    expect(breakAfterLog(cali, 1, 2, 90).kind).toBe('none');
  });
  it('plyometrics: same exercise -> program 120 s, new exercise -> none', () => {
    const jump = sess('jump', [item('a', 'reps'), item('b', 'reps')]);
    expect(breakAfterLog(jump, 0, 0, 90)).toEqual({ kind: 'program', sec: 120 });
    expect(breakAfterLog(jump, 0, 1, 90).kind).toBe('none');
  });
});
